"""Verify browser-produced volumes independently with connected-component labelling."""
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import numpy as np
from scipy.ndimage import label,generate_binary_structure

def invariants(data):
    pairs=set()
    for axis in range(3):
        grid=np.moveaxis(data,axis,0)
        a,b=grid[:-1],grid[1:]
        diff=a!=b
        pairs.update(np.unique(10*np.minimum(a[diff],b[diff])+np.maximum(a[diff],b[diff])))
    result=[]
    for code in range(10):
        mask=data==code if code else data>0
        result.append((label(mask)[1],label(~mask,generate_binary_structure(3,3))[1]))
    return pairs,result

def read(name):
    chunks=p.evaluate("""name=>{
      const a=window.trial[name],chunks=[];
      for(let i=0;i<a.length;i+=32768)chunks.push(btoa(String.fromCharCode(...a.subarray(i,i+32768))));
      return chunks;
    }""",name)
    W,H,D=p.evaluate("brainGrid().dims")  # read by the page from the label map header
    return np.frombuffer(b"".join(map(base64.b64decode,chunks)),dtype=np.uint8).reshape(D,H,W)

with sync_playwright() as d:
    browser=d.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":1080,"height":900})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/serial_growth.html").resolve().as_uri())
    require_panel("brain_atlas.js","Fetal brain atlas panel")  # the panel stays off without its CHN files
    p.evaluate("""()=>{
      const fit=constrainBrainMap;
      constrainBrainMap=(held,proposal,...options)=>{
        const start=performance.now(),result=fit(held,proposal,...options);
        window.trial={held,proposal,...result,elapsed:performance.now()-start};
        return result;
      };
    }""")
    def load(week):
        p.select_option("#atlasAge",str(week))
        p.click("#atlasLoad")
        p.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')")
        assert not p.is_checked("#constrainMasks")
    load(30)
    scores=[]
    previous=30
    for week in [34,38,30,38,34,30]:
        p.click("#holdAtlas")
        load(week)
        p.check("#constrainMasks")
        original,proposal,output=map(read,["held","proposal","data"])
        assert np.all((output==original)|(output==proposal))
        assert (output!=original).sum()==p.evaluate("trial.changed")>0
        assert (proposal!=original).sum()==p.evaluate("trial.requested")
        assert invariants(original)==invariants(output)
        print(previous,week,p.inner_text("#constrainReport"),p.evaluate("trial.elapsed"),flush=True)
        for code in range(1,10):
            p.select_option("#atlasCode",str(code))
            assert p.is_checked("#constrainMasks")
            if code!=4:
                scores.append([float(p.inner_text(k).split("overlap ")[1].split()[0])
                    for k in ("#alignmentReport","#fieldReport","#constrainReport")])
        p.select_option("#atlasCode","0")
        previous=week
    p.click("#releaseAtlas")
    assert not p.inner_text("#constrainReport") and not errors,errors
    browser.close()
    arr=np.array(scores)
    print("Mean original, unrestricted, constrained",arr.mean(axis=0),"worse than original",sum(arr[:,2]<arr[:,0]))
