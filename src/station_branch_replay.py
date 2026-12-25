"""Replay the original depth pairs and test one extra face layer without changing screening."""
from collections import Counter
import json
import subprocess
from playwright.sync_api import sync_playwright
from station_atlas_branch_test import locations,extract,bench,atlas_stream

paired="""async ({labels,points,centres,depth,extend})=>{
 const scale={centres,publishedDepth:[...centres.slice(0,2),depth]};
 return Promise.all([false,true].map(async published=>{
   const r=await routeOxygen(Uint16Array.from(labels),[16,16,16],scale,[],2,
     points,0,false,false,16,false,true,false,true,10,true,true,published,extend).result;
   if(r.extendReach!==extend||r.spacingMicrometres[2]!== (published?depth:centres[2])||
      r.frames.length!==17||r.frames.some((f,i)=>f.seconds!==i/16))throw Error("Invalid replay");
   return {cells:r.stats.activeCells,steps:r.stats.steps,added:r.stats.branches.added,
      frames:r.frames.map(f=>[f.effects,stationEffects(f,1)])};
 }));
}"""

def classify(pair):
    statuses=tuple(v["status"] for v in pair)
    if statuses!=("SAME_DIRECTION","SAME_DIRECTION"):
        return "/".join(statuses)
    if pair[0]["value"]*pair[1]["value"]<=0:return "DEPTH_REVERSAL"
    return "NEGATIVE" if pair[0]["value"]<0 else "POSITIVE"

def run(page):
    changes=Counter()
    cost=[0,0]
    for key,ids,depth in [("CS13-836",[46,47,42,41,51],15),("CS23-9226",[113,68,114,112,62],120)]:
        jobs=json.loads(subprocess.check_output(["node","-e",extract,json.dumps(ids),"holdout"],
              cwd=bench.ROOT,input=atlas_stream.fetch(key,"am")))
        assert [j["label"] for j in jobs]==ids
        for job in jobs:
            points,added=locations(job)
            assert points[0]!=points[1]
            runs=[page.evaluate(paired,dict(labels=job["labels"],points=points,centres=job["spacing"],
                    depth=depth,extend=extend)) for extend in (False,True)]
            assert all(r["steps"]==32 and r["added"]==added>0 for pair in runs for r in pair)
            assert all(a["cells"]==b["cells"] for a,b in runs)
            assert runs[0][0]["cells"]<=runs[1][0]["cells"]
            for j,pair in enumerate(runs):cost[j]+=pair[0]["cells"]
            tally=Counter()
            for i,site in enumerate(["edge","interior"]):
                for n in range(1,17):
                    for effect in ("loss","boundary","joint","interaction"):
                        before,after=[classify([r["frames"][n][i][effect] for r in pair]) for pair in runs]
                        changes[site,effect,before,after]+=1
                        if before!="NEGATIVE" or after!="NEGATIVE":tally[before,after]+=1
            print(key,job["label"],dict(tally),flush=True)
    print("cells",cost)
    for k,v in sorted(changes.items()): print(*k,v)
    assert sum(changes.values())==1280
    # How many stayed negative before the change is a result on the atlas files: compared with a
    # SHA-256 pin (licence not cleared, docs/grounding_sources.md section 15).
    from local_data import check_pin
    check_pin(sum(v for (_,_,b,_),v in changes.items() if b=="NEGATIVE"),"235aa062e6372588dbae00552abf36b8ff9c315e3da56cf02786980e764630e9","negative before")
    assert all(b=="NEGATIVE" or (s=="interior" and e in ("boundary","interaction")) for s,e,b,_ in changes)

if __name__=="__main__":
    with sync_playwright() as driver:
        browser=driver.chromium.launch(channel="msedge",headless=True)
        page=browser.new_page()
        page.goto((bench.ROOT/"pages/anatomy.html").as_uri())
        run(page)
        browser.close()
