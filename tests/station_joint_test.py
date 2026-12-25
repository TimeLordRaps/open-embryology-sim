"""Reconstruct both viewer checks on a fixed irregular grid for all saved times."""
import os
from pathlib import Path
import numpy as np
from scipy.ndimage import binary_dilation
from playwright.sync_api import sync_playwright
from adaptive_station_test import lattice

z,y,x=np.indices((4,5,14))
mask=(x!=7)|(y!=3)
labels=np.where(mask,1+(x+y+z<10),0)
target=(1,2,6)

def simulate(marks,pitch,d,steps,region=labels==2,rate=.1):
    op,parent,volume=lattice(mask,labels,marks,pitch,d)
    state=np.ones(len(parent))
    half=np.exp(-rate*region.flat[parent]/(2*steps))
    snapshots=[]
    for step in range(steps+1):
        if step%(steps//16)==0:
            snapshots.append(np.bincount(parent,weights=state*volume,minlength=mask.size))
        if step==steps:break
        state*=half
        slope=op@state
        state+=(slope+op@(state+slope/steps))/(2*steps)
        state*=half
    return np.array(snapshots)

def check(page,pitch,d,steps,alternate=False,extend=False):
    result=page.evaluate("""async ([labels,pitch,d,alternate,extend])=>{
      const centres=alternate?[pitch[0],pitch[1],pitch[2]*1.5]:pitch;
      const scale={centres,publishedDepth:pitch};
      const request=routeOxygen(Uint16Array.from(labels),[14,5,4],scale,[],2,
        [[6,2,1]],0,false,false,16,false,true,false,true,d,true,true,alternate,extend);
      return await request.result;
    }""",[labels.ravel().tolist(),pitch,d,alternate,extend])
    assert result["depthAssumption"]==("publishedDepth" if alternate else "centres")
    assert result["spacingMicrometres"]==pitch
    a,b=labels==1,labels==2
    edge=(a&binary_dilation(b))|(b&binary_dilation(a))
    depth=int(np.ceil(4*np.sqrt(2*d)/min(pitch)))+int(extend)
    marks=binary_dilation(edge,iterations=depth,mask=mask)
    base=simulate(marks,pitch,d,steps)
    idx=np.ravel_multi_index(target,mask.shape)
    frames=result["frames"]
    assert result["stats"]["steps"]==steps and result["reachLayers"]==depth
    assert [f["seconds"] for f in frames]==[i/16 for i in range(17)]
    def match(actual,expected):
        np.testing.assert_allclose(actual,expected,atol=1e-12,rtol=0)
    match([f["samples"][0] for f in frames],base[:,idx])
    expanded=binary_dilation(b,mask=mask)
    report=result["stats"]["branches"]
    assert report["added"]==int((expanded&~b).sum()) and report["status"]=="COMPARED"
    assert report["steps"]==steps and report["activeCells"]==result["stats"]["activeCells"]
    values={}
    for key,region,loss in [("loss",b,.15),("boundary",expanded,.1),("joint",expanded,.15)]:
        ref=simulate(marks,pitch,d,steps,region,loss)
        values[key]=np.array([f["branches"][key][0] for f in frames])
        match(values[key],ref[:,idx])
        assert abs(report["residualAttomoles"][key])<mask.sum()*np.prod(pitch)*1e-12
    interaction=(values["joint"]-values["boundary"])-(values["loss"]-base[:,idx])
    print(steps,"added",report["added"],"final interaction",interaction[-1],flush=True)
    assert abs(interaction[-1])>1e-10
    for axis,key,reference in [("spatial","uniformComparison",simulate(mask,pitch,d,steps)),
                               ("temporal","timeCheck",simulate(marks,pitch,d,2*steps))]:
        peaks=np.abs(reference-base).max(axis=1)
        summary=result["stats"]["sensitivity"][axis]
        assert summary["status"]=="COMPARED" and peaks.max()>1e-12
        match([f[key]["maximum"] for f in frames],peaks)
        match([f[key]["samples"][0] for f in frames],reference[:,idx])
        match(summary["peak"],peaks.max())
        refined={}
        for name,region,loss in [("loss",b,.15),("boundary",expanded,.1),("joint",expanded,.15)]:
            field=simulate(mask if axis=="spatial" else marks,pitch,d,steps if axis=="spatial" else 2*steps,region,loss)
            match([f[key]["branches"][name][0] for f in frames],field[:,idx])
            refined[name]=field[:,idx]-reference[:,idx]
            assert abs(report["checkResidualsAttomoles"][key][name])<mask.sum()*np.prod(pitch)*1e-12
        refined["interaction"]=refined["joint"]-refined["boundary"]-refined["loss"]
        for name,contrast in refined.items():
            match([f["effects"][name][axis] for f in frames],contrast)
            match([f["effects"][name]["value"] for f in frames],
                  interaction if name=="interaction" else values[name]-base[:,idx])
        print(steps,axis,summary["peak"],flush=True)

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    page.goto(Path("pages/anatomy.html").resolve().as_uri())
    check(page,[9,10,18],20,32,alternate=True)
    check(page,[4,4,4],10,64)
    check(page,[9,10,18],20,32,alternate=True,extend=True)
    browser.close()
