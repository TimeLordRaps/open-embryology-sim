"""Compare all source route samples against independent local calculations."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from playwright.sync_api import sync_playwright
from station_route_fixture import extracts
from station_domain_reference import local_trajectory
from pathlib import Path
import numpy as np
jobs=extracts()
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    page.goto(Path("pages/anatomy.html").resolve().as_uri())
    for job in jobs:
        k=job["points"].index(job["centre"])
        result=page.evaluate("""async ([job,k])=>await routeOxygen(Uint16Array.from(job.labels),
          [32,32,32],{centres:job.spacing},[],2,job.points,k,false,false,-1).result""",[job,k])
        probe=result["stats"]["probe"]
        print(job["label"],probe["covered"],len(probe["batches"]),probe["work"],flush=True)
        assert probe["covered"]==len(job["points"]) and probe["coverageStatus"]=="COMPLETE"
        assert result["scope"]["dimensionsXYZ"]==[32]*3 and result["model"]=="source-route-probe-1"
        labels=np.reshape(job["labels"],(32,)*3)
        print("mask",np.count_nonzero(labels==0),flush=True)
        for j,point in enumerate(job["points"]):
            slot=probe["slots"][j]
            for level,n in enumerate((2,4,8)):
                reference=local_trajectory(labels,job["spacing"],point,n)
                np.testing.assert_allclose(probe["byLevel"][level][slot],reference,atol=2e-14,rtol=0)
            np.testing.assert_allclose([f["samples"][j] for f in result["frames"]],reference,atol=2e-14,rtol=0)
    # A long input with both ends cropped. Verify the source array stays usable.
    labels=np.full((3,4,160),2)
    labels[:,:,77:79]=1
    spacing=[24,36,72]
    points=[[76,0,0],[80,2,1],[85,3,2]]
    result=page.evaluate("""async ([raw,spacing,points])=>{
      const values=Uint16Array.from(raw);
      const result=await routeOxygen(values,[160,4,3],{centres:spacing},[],2,points,1,false,false,-1).result;
      if(values.length!==raw.length || values.some((v,i)=>v!==raw[i]))throw Error("Source mutated");
      return result;
    }""",[labels.ravel().tolist(),spacing,points])
    assert result["scope"]["originXYZ"]==[28,0,0]
    assert result["scope"]["dimensionsXYZ"]==[106,4,3]
    probe=result["stats"]["probe"]
    for j,point in enumerate(points):
        for level,n in enumerate((2,4,8)):
            np.testing.assert_allclose(probe["byLevel"][level][probe["slots"][j]],
                local_trajectory(labels,spacing,point,n),atol=2e-14,rtol=0)
    print("PASS source offset and input preservation")
    browser.close()
