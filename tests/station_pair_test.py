"""Exercise paired worker reports at the two previously grid-dependent interior sites."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from station_branch_replay import locations,extract,bench,atlas_stream,classify
from playwright.sync_api import sync_playwright
import json
import subprocess

def check(page):
    ids=[113,68,114,112,62]
    jobs=json.loads(subprocess.check_output(["node","-e",extract,json.dumps(ids),"holdout"],
        cwd=bench.ROOT,input=atlas_stream.fetch("CS23-9226","am")))
    assert [j["label"] for j in jobs]==ids
    for job in jobs:
        if job["label"] not in (68,62):continue
        points,_=locations(job)
        rows=page.evaluate("""async ({labels,points,spacing})=>{
          const scale={centres:spacing,publishedDepth:[...spacing.slice(0,2),120]};
          const r=await routeOxygen(Uint16Array.from(labels),[16,16,16],scale,[],2,points,1,
            false,false,16,false,true,false,true,10,true,true,false,false,true,true).result;
          const report=r.stats.sensitivity.depthPair;
          if(report.status!=="COMPARED"||r.frames.length!==17)throw Error("Incomplete depth comparison");
          for(const f of r.frames.slice(1)){
            for(const [key,row] of Object.entries(f.routeScreen)){
              if(row.length!==2||row[0]!=="AGREES"||row[1]!==f.depthPair[key].status)
                throw Error("Unexpected interface or interior classification");
            }
          }
          return r.frames.slice(1).map(f=>[f.effects,f.gridPair,f.depthPair]);
        }""",dict(labels=job["labels"],points=points,spacing=job["spacing"]))
        gained=lost=consistent=0
        for n in range(16):
            for effect in ("loss","joint","boundary","interaction"):
                first,extra,combined=rows[n]
                report=combined[effect]
                original=[first[effect],report["alternate"]]
                extended=[extra[effect]["extra"],report["alternateExtra"]]
                a=classify(original)=="NEGATIVE"
                b=classify(extended)=="NEGATIVE"
                assert (report["status"]=="AGREES")==(a and b)
                if a!=b:assert report["status"] in ("GRID_DEPENDENT","BOTH_DEPENDENT")
                shift=max(abs(pair[0]["value"]-pair[1]["value"]) for pair in (original,extended))
                assert shift==report["maximumDepthShift"]
                gained+=b and not a
                lost+=a and not b
                consistent+=a and b
        print(job["label"],gained,lost,consistent,flush=True)
        assert (gained,lost,consistent)=={68:(32,0,32),62:(0,15,32)}[job["label"]]

if __name__=="__main__":
    with sync_playwright() as driver:
        browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
        page=browser.new_page()
        page.goto((bench.ROOT/"pages/anatomy.html").as_uri())
        check(page)
        browser.close()
