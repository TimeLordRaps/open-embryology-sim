"""Measure complete selected contact sections against the pinned specimen in memory."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
import numpy as np
import subprocess, sys
from station_domain_reference import local_trajectory
from playwright.sync_api import sync_playwright
import atlas_stream
import adaptive_station_benchmark as bench

early=sys.argv[1:]==["--stage13"]
if not early and sys.argv[1:]:raise SystemExit("Use --stage13 or no arguments")
raw=atlas_stream.fetch("CS13-836" if early else "CS23-9226","am")
script=bench.extract.replace("jobs.push({width,label,spacing,labels});",
    "if(width===32) jobs.push({label,spacing,labels,cells,dims,origin:[x,y,z],excluded:[...excluded]});")
if early:
    script=script.replace("if(Math.abs(spacing[2]-144.28212560386473)>1e-9)", "if(Math.abs(spacing[2]-16.55130081300813)>1e-9)").replace(
        "of [114,68]", "of [41,42]").replace("[113,label,63,62],true","[46,47,42,41,51]").replace("r.target===62","r.target===47")
jobs=bench.node(script,raw)
assert [job["label"] for job in jobs]==([41,42] if early else [114,68])
decoder="process.stdout.write(require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0)).values)"
volume=np.frombuffer(subprocess.check_output(["node","-e",decoder],cwd=bench.ROOT,input=raw),
                     dtype=np.uint8).reshape(jobs[0]["dims"][::-1])
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    page.goto((bench.ROOT/"pages/anatomy.html").as_uri())
    page.evaluate("""()=>{const f=document.createElement('input');f.type='file';f.id='specimen';document.body.append(f)}""")
    page.set_input_files("#specimen",{"name":"specimen.am","mimeType":"application/octet-stream","buffer":raw})
    page.evaluate("""async ()=>{window.specimenData=decodeAmira(new Uint8Array(await document.querySelector('#specimen').files[0].arrayBuffer()))}""")
    for job in jobs:
        points=np.array(job["cells"])
        print("section",job["label"],len(points),job["dims"],np.ptp(points,axis=0),flush=True)
        result=page.evaluate("""async job=>{
          const {values,dims}=window.specimenData;
          const k=Math.floor(job.cells.length/2),start=performance.now();
          const initial=await routeOxygen(values,dims,{centres:job.spacing},job.excluded,job.label,
            job.cells,k,false,false,-1).result;
          const mid=performance.now();
          const trial=await routeOxygen(values,dims,{centres:job.spacing},job.excluded,job.label,
            job.cells,k,false,false,-2).result;
          const elapsed=performance.now()-mid;
          const near=job.cells.map(p=>p.map((v,i)=>v-job.origin[i])).filter(p=>p.every(v=>v>=0&&v<32));
          const small=await routeOxygen(Uint16Array.from(job.labels),[32,32,32],{centres:job.spacing},[],2,
            near,near.findIndex(p=>p.every((v,i)=>v===job.cells[k][i]-job.origin[i])),false,false,-1).result;
          return {elapsed,trial,small,initial,standard:mid-start};
        }""",job)
        trial=result["trial"]
        probe=trial["stats"]["probe"]
        assert probe["levels"]==([1,2,4] if early else [2,4,8])
        assert ("fallback" in probe)==early
        print("coverage",probe["covered"],probe["eligible"],len(probe["batches"]),probe["work"],
              "milliseconds",result["elapsed"],flush=True)
        old=result["initial"]
        print("standard",old["stats"]["probe"]["covered"],result["standard"],flush=True)
        assert probe["coverageStatus"]=="COMPLETE" and probe["covered"]==len(points)
        assert probe["limit"]==24 and old["stats"]["probe"]["limit"]==8
        assert all(b["work"]<=30_000_000 for b in probe["batches"])
        for j,slot in enumerate(old["stats"]["probe"]["slots"]):
            if slot is not None:
                np.testing.assert_array_equal(np.array(probe["byLevel"])[:,probe["slots"][j]],
                                              np.array(old["stats"]["probe"]["byLevel"])[:,slot])
        included=((points>=job["origin"])&(points<np.array(job["origin"])+32)).all(axis=1)
        samples=np.array([f["samples"] for f in trial["frames"]],float)
        cropped=np.array([f["samples"] for f in result["small"]["frames"]],float)
        assert samples.shape==(17,len(points)) and np.isfinite(samples).all() and np.isfinite(cropped).all()
        print("matched",included.sum(),"peak crop difference",np.nanmax(abs(cropped-samples[:,included])),flush=True)
        codes=np.ones(256,dtype=np.uint8)
        codes[job["excluded"]]=0
        codes[job["label"]]=2
        selected={batch["anchor"] for batch in probe["batches"]}|{0,len(points)-1}
        selected.add(np.flatnonzero(included)[np.unravel_index(np.argmax(abs(cropped-samples[:,included])),cropped.shape)[1]])
        margin=max((p["jumps"]+p["n"]-1)//p["n"] for p in probe["plans"])
        for j in sorted(selected):
            start=np.maximum(points[j]-margin,0)
            end=points[j]+margin+1
            box=codes[volume[tuple(slice(a,b) for a,b in zip(start,end))[::-1]]]
            for level,n in enumerate(probe["levels"]):
                plan=next(plan for plan in probe["plans"] if plan["n"]==n)
                assert plan["jumps"]<=margin*n
                expected=local_trajectory(box,job["spacing"],points[j]-start,n,masked=True)
                np.testing.assert_allclose(probe["byLevel"][level][probe["slots"][j]],expected,atol=2e-14,rtol=0)
        print("independent positions",len(selected),flush=True)
    browser.close()
