"""Verify browser-produced volumes independently with connected-component labelling."""
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64
import numpy as np
from scipy.ndimage import label,generate_binary_structure,binary_erosion,binary_dilation,find_objects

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
    p.evaluate("""()=>{
      const measure=brainBoundary;
      brainBoundary=(grid,target,...args)=>{
        window.trial.target=target;
        return measure(grid,target,...args);
      };
    }""")
    load(30)
    def score(a,b):
        box=find_objects((a|b).astype("uint8"))[0]
        a,b=a[box],b[box]
        x=a^binary_erosion(a)
        y=b^binary_erosion(b)
        return ((x&binary_dilation(y)).sum()+(y&binary_dilation(x)).sum())/(x.sum()+y.sum())
    results=[]
    for week in [34,38,30,38,34,30]:
        p.click("#holdAtlas")
        load(week)
        p.select_option("#boundaryOrder","standard")
        p.check("#constrainMasks")
        original,target,standard=map(read,["held","target","data"])
        p.select_option("#boundaryOrder","supported")
        revised=read("data")
        assert invariants(original)==invariants(revised)==invariants(standard)
        assert np.all((revised==original)|(revised==read("proposal")))
        p.select_option("#boundaryOrder","agreed")
        agreed=read("data")
        assert invariants(original)==invariants(agreed)
        assert np.all((agreed==original)|((agreed==standard)&(agreed==revised)))
        print("Rechecked",p.inner_text("#constrainReport"),flush=True)
        for code in range(10):
            p.select_option("#atlasCode",str(code))
            masks=[m==code if code else m>0 for m in (original,standard,revised,agreed,target)]
            y=masks[-1]
            diff=masks[1]^masks[2]
            peak=int(diff.sum(axis=(1,2)).argmax())
            if diff.any():
                p.click("#orderPeak")
                assert int(p.input_value("#atlasPlane"))==peak
            assert p.inner_text("#orderStats").startswith(f"{diff.sum()} of {(masks[1]|masks[2]).sum()} cells")
            first=diff&(masks[1]==y)
            assert p.inner_text("#orderCounts").endswith(f"Amber {first.sum()} · Turquoise {diff.sum()-first.sum()}")
            pixels=p.evaluate("""()=>{
              const c=document.getElementById('orderSlice'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
              return btoa(String.fromCharCode(...d.filter((v,i)=>i%4===0)));
            }""")
            expected=np.where(diff[peak],np.where(first[peak],255,66),np.where(y[peak],72,0))
            np.testing.assert_array_equal(np.frombuffer(base64.b64decode(pixels),dtype=np.uint8).reshape(expected.shape),expected[::-1,::-1])
            values=[score(x,y) for x in masks[:-1]]
            display=p.inner_text("#boundaryReport")
            assert f"Original {values[0]:.4f}" in display and f"Constrained {values[3]:.4f}" in display,display
            overlaps=[2*(x&y).sum()/(x.sum()+y.sum()) for x in masks[:-1]]
            if code not in (0,4):
                results.append(values+overlaps)
        print(week,np.mean(results[-8:],axis=0),flush=True)
    v=np.array(results)
    print("Means",v.mean(axis=0),"boundary regressions",sum(v[:,2]<v[:,1]),"overlap regressions",sum(v[:,6]<v[:,5]),"agreed worse than standard",sum(v[:,3]<v[:,1]),sum(v[:,7]<v[:,5]))
    assert not errors,errors
    browser.close()
