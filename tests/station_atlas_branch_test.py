"""Matched synthetic loss branches on two pinned reconstructions. No atlas output."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from collections import Counter
import json
import subprocess
import numpy as np
from scipy.ndimage import binary_dilation
from playwright.sync_api import sync_playwright
import atlas_stream
import adaptive_station_benchmark as bench
from station_stage_test import extract

worker="""async ({labels,points,spacing})=>{
 const trial=await routeOxygen(Uint16Array.from(labels),[16,16,16],{centres:spacing},[],2,
    points,0,false,false,16,false,true,false,true,10,true,true).result;
 return {stats:trial.stats,frames:trial.frames.map(f=>[f.effects,stationEffects(f,1)]),
   times:trial.frames.map(f=>f.seconds)};
}"""

def locations(job):
    grid=np.array(job["labels"]).reshape((16,)*3)
    selected=grid==2
    edge=selected & binary_dilation(grid==1)
    assert edge.any()
    coords=np.indices(grid.shape)
    distance=((coords-8)**2).sum(axis=0)
    def nearest(region):
        z,y,x=np.unravel_index(np.where(region,distance,np.inf).argmin(),grid.shape)
        return [int(x),int(y),int(z)]
    core=selected
    while True:
        smaller=core & ~binary_dilation(~core, border_value=1)
        if not smaller.any():break
        core=smaller
    return [nearest(edge),nearest(core)],int((binary_dilation(selected)&(grid==1)).sum())

def run(page):
    counts=Counter()
    changes={}
    for key,ids,depth in [("CS13-836",[46,47,42,41,51],15),("CS23-9226",[113,68,114,112,62],120)]:
        jobs=json.loads(subprocess.check_output(["node","-e",extract,json.dumps(ids),"holdout"],
            cwd=bench.ROOT,input=atlas_stream.fetch(key,"am")))
        assert [j["label"] for j in jobs]==ids
        for job in jobs:
            points,added=locations(job)
            assert points[0]!=points[1]
            pair=[]
            for pitch in [job["spacing"],job["spacing"][:2]+[depth]]:
                row=page.evaluate(worker,dict(labels=job["labels"],points=points,spacing=pitch))
                assert row["times"]==[i/16 for i in range(17)]
                assert row["stats"]["branches"]["added"]==added>0
                pair.append(row)
            assert all(pair[0]["stats"][k]==pair[1]["stats"][k] for k in ("steps","activeCells","faces"))
            for i,site in enumerate(["edge","interior"]):
                for n in range(1,17):
                    for effect in ("loss","boundary","joint","interaction"):
                        a,b=[r["frames"][n][i][effect] for r in pair]
                        if any(r["status"]!="SAME_DIRECTION" for r in (a,b)):
                            state="flagged"
                        elif a["value"]*b["value"]<=0:
                            state="reversal"
                        else:
                            state="negative" if a["value"]<0 else "positive"
                        counts[site,effect,state]+=1
                        change=abs(a["value"]-b["value"])
                        changes[site,effect]=max(changes.get((site,effect),0),change)
            print(key,job["label"],"paired",flush=True)
    assert sum(counts.values())==1280
    for site,effect in sorted(changes):
        print(site,effect,[counts[site,effect,s] for s in ("negative","positive","flagged","reversal")],
              "peak depth change",changes[site,effect],flush=True)

if __name__=="__main__":
    with sync_playwright() as driver:
        browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
        page=browser.new_page()
        page.goto((bench.ROOT/"pages/anatomy.html").as_uri())
        run(page)
        browser.close()
