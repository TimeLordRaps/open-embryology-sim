"""Probe overlapping 16-cell crops within existing 32-cell atlas extracts in memory."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from playwright.sync_api import sync_playwright
from station_route_fixture import extracts
from station_domain_reference import check_domains, trajectories
import adaptive_station_benchmark as bench
import numpy as np

jobs=extracts()
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    page.goto((bench.ROOT/"pages/anatomy.html").as_uri())
    for job in jobs:
        k=job["points"].index(job["centre"])
        result=page.evaluate("""async ([job,k])=>await routeOxygen(Uint16Array.from(job.labels),
          [32,32,32],{centres:job.spacing},[],2,job.points,k,false,false,16,false,false,false,false,
          10,false,false,false,false,false,false,true).result""",[job,k])
        report=result["stats"]["overlap"]
        assert report["status"]=="COMPARED" and report["coverage"][k]==3
        union=report["union"]
        print(job["label"],union["peak"],union["residualAttomoles"],union["activeCells"])
        assert union["status"]=="SOLVED" and union["matchedSteps"]
        assert sorted(union["dimensionsXYZ"])==[16,16,24]
        cut=tuple(slice(o,o+d) for o,d in zip(union["originXYZ"][::-1],union["dimensionsXYZ"][::-1]))
        count=np.count_nonzero(np.reshape(job["labels"],(32,32,32))[cut])
        assert union["sourceCells"]==count and union["activeCells"]==64*count
        assert abs(union["residualAttomoles"])<result["frames"][0]["union"]["amountAttomoles"]*1e-9
        origins=np.array([s["originXYZ"] for s in result["windowScopes"]])
        assert len(np.unique(origins,axis=0))==3
        local=np.array(job["points"])[None,:,:]-origins[:,None,:]
        included=((local>=0)&(local<16)).all(axis=2)
        np.testing.assert_array_equal(included.sum(axis=0),report["coverage"])
        e=report["expanded"]
        sensitivity=report["sensitivity"]
        print(job["label"],sensitivity["counts"],sensitivity["peak"],flush=True)
        assert sensitivity["status"]=="COMPARED"
        for j,t in enumerate(sensitivity["trend"]):
            if not included[:,j].any():
                assert t is None
                continue
            first=max(abs(f["inner"]["samples"][j]-f["union"]["samples"][j]) for f in result["frames"])
            last=max(f["lastChange"][j] for f in result["frames"])
            assert t["firstPeak"]==first and t["lastPeak"]==last
            expected="unresolved" if abs(first-last)<=128*np.finfo(float).eps else "smaller" if first>last else "larger"
            assert t["status"]==expected
            if expected=="larger":print("larger",j,t,flush=True)
        assert sum(sensitivity["counts"].values())==included.any(axis=0).sum()
        assert report["inner"]["scope"]["dimensionsXYZ"]==[18,26,18]
        assert e["status"]=="SOLVED" and e["matchedSteps"]
        low=np.maximum(origins.min(axis=0)-2,0)
        high=np.minimum(origins.max(axis=0)+18,32)
        np.testing.assert_array_equal(e["scope"]["originXYZ"],low)
        np.testing.assert_array_equal(e["scope"]["dimensionsXYZ"],high-low)
        points=np.array(job["points"])
        inside=((points>=low)&(points<high)).all(axis=1)
        assert e["covered"]==inside.sum() and e["added"]==(inside&~included.any(axis=0)).sum()
        assert len(result["frames"])==17
        for i,f in enumerate(result["frames"]):
            v=np.array([f["samples"],*f["neighborSamples"]],float)
            assert f["seconds"]==i/16
            np.testing.assert_array_equal(np.isfinite(v),included)
            for j,col in enumerate(v.T):
                valid=col[np.isfinite(col)]
                joined=f["union"]["samples"][j]
                extra=f["expanded"]["samples"][j]
                assert f["lastChange"][j]==(None if joined is None else abs(extra-f["inner"]["samples"][j]))
                assert (extra is not None)==inside[j]
                assert f["expanded"]["change"][j]==(None if joined is None else abs(extra-joined))
                assert (joined is None)==(len(valid)==0)
                assert f["union"]["maxCropChange"][j]==(max(abs(valid-joined)) if len(valid) else None)
                assert f["windowSpread"][j]==(float(np.ptp(valid)) if len(valid)>1 else None)
        chosen=np.flatnonzero(report["coverage"])
        positions=np.array(job["points"])[chosen]-union["originXYZ"]
        reference=trajectories(np.reshape(job["labels"],(32,32,32))[cut],job["spacing"],positions,
                               steps=union["steps"],subdivisions=2)
        values=np.array([f["union"]["coarseSamples"] for f in result["frames"]],float)
        differences=np.array([f["union"]["gridChange"] for f in result["frames"]],float)
        baseline=np.array([f["union"]["samples"] for f in result["frames"]],float)
        np.testing.assert_array_equal(np.isnan(values),np.isnan(baseline))
        np.testing.assert_allclose(values[:,chosen],reference,atol=1e-12,rtol=0)
        np.testing.assert_allclose(differences,abs(baseline-values),atol=0,rtol=0)
        assert union["spatial"]["peak"]["value"]==np.nanmax(differences)
        print("browser grid peak",job["label"],union["spatial"]["peak"],flush=True)
        check_domains(job,result)
        print(job["label"],len(job["points"]),sum(n>=2 for n in report["coverage"]),report["peak"],flush=True)
    browser.close()

