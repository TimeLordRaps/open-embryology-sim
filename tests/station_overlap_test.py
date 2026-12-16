"""Check reflecting windows against separate sparse solves and a larger domain."""
from pathlib import Path
import os
import numpy as np
from playwright.sync_api import sync_playwright
from adaptive_station_test import lattice

z,y,x=np.indices((4,4,24))
grid=np.where(((x==3)|(x==19))&(y!=1),1,2)
grid[(z==3)&(y==3)]=0

def reference(labels,mass=None,subdivisions=4):
    mask=labels!=0
    op,source,volume=lattice(mask,labels,mask,[4,4,4],subdivisions=subdivisions)
    state=np.ones(len(volume))
    half=np.exp(-.05*(labels.flat[source]==2)/64)
    rows=[]
    for step in range(65):
        if step%4==0:
            field=np.bincount(source,weights=state*volume,minlength=mask.size).reshape(labels.shape)
            rows.append(field[1,1,:])
            if mass is not None:mass.append(field.sum()*.064)
        if step==64:break
        state*=half
        slope=op@state
        state+=(slope+op@(state+slope/64))/128
        state*=half
    return np.array(rows)

def verify(r):
    assert r["model"]=="route-window-comparison-1"
    report=r["stats"]["overlap"]
    origins=[s["originXYZ"] for s in r["windowScopes"]]
    assert origins==[[4,0,0],[0,0,0],[8,0,0]],origins
    assert report["coverage"]==[1]*4+[2]*4+[3]*8+[2]*4+[1]*4
    assert all(w["steps"]==64 for w in report["windows"])
    fields=np.full((3,17,24),np.nan)
    mass=[]
    full=reference(grid,mass)
    union=report["union"]
    assert union["status"]=="SOLVED" and union["matchedSteps"]
    assert union["dimensionsXYZ"]==[24,4,4] and union["originXYZ"]==[0,0,0]
    assert union["sourceCells"]==360 and union["activeCells"]==360*64
    assert abs(union["residualAttomoles"])<1e-10
    spatial=union["spatial"]
    assert spatial["coarseCells"]==360*8 and spatial["steps"]==union["steps"]==64
    assert abs(spatial["coarseResidualAttomoles"])<1e-10
    coarse=reference(grid,subdivisions=2)
    change=abs(coarse-full)
    np.testing.assert_allclose([f["union"]["coarseSamples"] for f in r["frames"]],coarse,atol=1e-12,rtol=0)
    np.testing.assert_allclose([f["union"]["gridChange"] for f in r["frames"]],change,atol=1e-12,rtol=0)
    peak=spatial["peak"]
    assert abs(peak["value"]-change.max())<1e-12 and peak["value"]>1e-5
    assert abs(change[round(peak["seconds"]*16),peak["position"]]-change.max())<1e-12
    assert np.all(np.diff(mass)<0)
    np.testing.assert_allclose([f["union"]["samples"] for f in r["frames"]],full,atol=1e-12,rtol=0)
    np.testing.assert_allclose([f["union"]["amountAttomoles"] for f in r["frames"]],mass,atol=1e-12,rtol=0)
    for i,(start,_,_) in enumerate(origins):
        fields[i,:,start:start+16]=reference(grid[:,:,start:start+16])
        samples=[f["samples"] if not i else f["neighborSamples"][i-1] for f in r["frames"]]
        np.testing.assert_allclose(np.array(samples,float),fields[i],atol=1e-12,rtol=0)
    np.testing.assert_allclose([f["union"]["maxCropChange"] for f in r["frames"]],
                               np.nanmax(abs(fields-full),axis=0),rtol=0,atol=1e-12)
    assert union["peak"]["value"]>.01
    spread=np.nanmax(fields,axis=0)-np.nanmin(fields,axis=0)
    spread[:,np.array(report["coverage"])<2]=np.nan
    np.testing.assert_allclose(np.array([f["windowSpread"] for f in r["frames"]],float),spread,atol=1e-12,rtol=0)
    assert [f["seconds"] for f in r["frames"]]==[i/16 for i in range(17)]
    peak=report["peak"]
    assert abs(peak["value"]-np.nanmax(spread))<1e-12
    assert abs(peak["value"]-spread[round(peak["seconds"]*16),peak["position"]])<1e-12
    print(peak,"max crop vs full",np.nanmax(abs(fields-full)),flush=True)

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    for entry in ("anatomy.html","label_stack.html"):
        page=browser.new_page()
        page.goto((Path(__file__).resolve().parent.parent/"pages"/entry).as_uri())
        page.evaluate("""values=>{
          const data=Uint16Array.from(values),dims=[24,4,4],scale={centres:[4,4,4]};
          const path=Array.from({length:24},(_,i)=>120+i);
          const trace=window.overlapTrace={nodes:path.map((_,step)=>({step})),comparison:{trials:[]}};
          const panel=routeInspector(data,dims,scale.centres,path,{trace,label:2},[],()=>{},
            (cells,k,...opts)=>routeOxygen(data,dims,scale,[],2,cells,k,...opts));
          panel.id="probe";
          document.body.append(panel);
          panel.querySelector("input").value=12;
          panel.querySelector("[data-solver]").value="overlap";
          panel.querySelector("[data-oxygen-route]").checked=true;
          panel.open=true;
        }""",grid.ravel().tolist())
        page.wait_for_function("()=>window.overlapTrace.oxygen || document.querySelector('#probe [data-oxygen-note]').textContent.includes('unavailable')")
        panel=page.locator("#probe")
        r=page.evaluate("()=>window.overlapTrace.oxygen")
        assert r,panel.locator("[data-oxygen-note]").inner_text()
        verify(r)
        page.evaluate("()=>{window.savedWindow=window.overlapTrace.oxygen}")
        for mode,caption in [("resolution","Spatial resolution at ring"),("joined","Joined concentration at ring"),("change","Largest absolute crop change")]:
            panel.locator("[data-window-view]").select_option(mode)
            assert caption in panel.locator("[data-oxygen-note]").inner_text()
            if mode=="resolution":
                assert panel.locator('[data-window-view] option[value="fineRoute"]').evaluate("option=>option.disabled")
                assert "Finer ring calculation unavailable" in panel.locator("[data-oxygen-note]").inner_text()
            assert page.evaluate("()=>window.savedWindow===window.overlapTrace.oxygen")
        if os.getenv("WINDOW_PREVIEW"):
            panel.locator("[data-oxygen-note]").screenshot(path=os.environ["WINDOW_PREVIEW"]+entry+"-readout.png")
            panel.locator("canvas").first.screenshot(path=os.environ["WINDOW_PREVIEW"]+entry+".png")
        panel.locator("[data-solver]").select_option("reach")
        page.wait_for_function("()=>window.overlapTrace.oxygen?.widthOnly===16&&!window.overlapTrace.oxygen.overlap")
        assert "overlap" not in page.evaluate("()=>window.overlapTrace.oxygen.stats")
        page.evaluate("""async ()=>{
          const solve=(n,k)=>routeOxygen(new Uint8Array(n*4).fill(2),[n,2,2],{centres:[24,24,144]},[],2,
            [[k,0,0]],0,false,false,16,false,false,false,false,10,false,false,false,false,false,false,true).result;
          const limited=await routeOxygen(new Uint8Array(24*16*13).fill(2),[24,16,13],{centres:[3.5,3.5,3.5]},[],2,
            [[12,8,8]],0,false,false,16,false,false,false,false,10,false,false,false,false,false,false,true).result;
          if(limited.stats.overlap.union.status!=="UNKNOWN"||limited.stats.overlap.status!=="COMPARED"||limited.frames.some(f=>f.union))throw Error("Budget fallback failed");
          const cap=await routeOxygen(new Uint8Array(28*20*20).fill(2),[28,20,20],{centres:[4,4,4]},[],2,
            [[14,10,10]],0,false,false,16,false,false,false,false,10,false,false,false,false,false,false,true).result;
          if(cap.stats.overlap.expanded.reason!=="expanded solve exceeds work budget"||
             cap.frames.some(f=>!f.union||f.expanded))throw Error("Expansion budget fallback failed");
          const outside=new Uint8Array(28*4).fill(2);
          outside[0]=1;
          const challenge=await routeOxygen(outside,[28,2,2],{centres:[4,4,4]},[],2,
            [[2,0,0],[14,0,0]],1,false,false,16,false,false,false,false,10,false,false,false,false,false,false,true).result;
          const t=challenge.stats.overlap.sensitivity.trend[0];
          if(t.status!=="larger"||t.firstPeak!==0||t.lastPeak<1e-6)throw Error("Missed outer tissue effect");
          const clipped=await solve(26,13);
          if(clipped.stats.overlap.sensitivity.status!=="UNKNOWN"||clipped.frames.some(f=>f.lastChange))
            throw Error("Duplicate domain used as evidence");
          const same=await solve(16,8),flat=await solve(24,12);
          if(same.frames.some(f=>f.union)||same.stats.overlap.union.status!=="UNKNOWN"||same.stats.overlap.status!=="UNKNOWN"||same.frames.some(f=>f.windowSpread[0]!==null))
            throw Error("Single crop counted as agreement");
          if(flat.stats.overlap.coverage[0]!==3||flat.stats.overlap.peak.value!==0)
            throw Error("Uniform field should agree");
        }""")
        page.reload()
        wide=np.pad(grid,((0,0),(0,0),(2,2)),mode="edge")
        wide[:,:,:2]=1
        wide[1,1,:]=2
        page.evaluate("""values=>{
          const data=Uint16Array.from(values),dims=[28,4,4],scale={centres:[4,4,4]};
          const path=Array.from({length:28},(_,i)=>140+i);
          const trace=window.overlapTrace={nodes:path.map((_,step)=>({step})),comparison:{trials:[]}};
          const panel=routeInspector(data,dims,scale.centres,path,{trace,label:2},[],()=>{},
            (cells,k,...opts)=>routeOxygen(data,dims,scale,[],2,cells,k,...opts));
          panel.id="probe";
          document.body.append(panel);
          panel.querySelector("input").value=14;
          panel.querySelector("[data-solver]").value="overlap";
          panel.querySelector("[data-oxygen-route]").checked=true;
          panel.open=true;
        }""",wide.ravel().tolist())
        page.wait_for_function("()=>window.overlapTrace.oxygen || document.querySelector('#probe [data-oxygen-note]').textContent.includes('unavailable')")
        panel=page.locator("#probe")
        r=page.evaluate("()=>window.overlapTrace.oxygen")
        assert r,panel.locator("[data-oxygen-note]").inner_text()
        e=r["stats"]["overlap"]["expanded"]
        assert e["covered"]==28 and e["added"]==4 and e["matchedSteps"]
        full=reference(wide)
        base=reference(wide[:,:,2:-2])
        middle=reference(wide[:,:,1:-1])
        sensitivity=r["stats"]["overlap"]["sensitivity"]
        assert sensitivity["status"]=="COMPARED"
        first=abs(middle[:,1:-1]-base).max(axis=0)
        second=abs(full[:,2:-2]-middle[:,1:-1]).max(axis=0)
        print(sensitivity["counts"],first.max(),second.max())
        for j,t in enumerate(sensitivity["trend"][2:-2]):
            np.testing.assert_allclose([t["firstPeak"],t["lastPeak"]],[first[j],second[j]],atol=1e-12,rtol=0)
            if abs(first[j]-second[j])>2e-12:
                assert t["status"]==("smaller" if first[j]>second[j] else "larger")
        for i,f in enumerate(r["frames"]):
            assert f["lastChange"][:2]==f["lastChange"][-2:]==[None,None]
            np.testing.assert_allclose(f["inner"]["samples"][1:-1],middle[i],atol=1e-12,rtol=0)
            np.testing.assert_allclose(f["lastChange"][2:-2],abs(full[i,2:-2]-middle[i,1:-1]),atol=1e-12,rtol=0)
            row=f["expanded"]
            np.testing.assert_allclose(row["samples"],full[i],atol=1e-12,rtol=0)
            assert row["change"][:2]==row["change"][-2:]==[None,None]
            np.testing.assert_allclose(row["change"][2:-2],abs(full[i,2:-2]-base[i]),atol=1e-12,rtol=0)
        for mode,caption in [("successive","Second expansion step at ring"),("expanded","Expanded concentration"),("padding","Absolute change after expansion")]:
            panel.locator("[data-window-view]").select_option(mode)
            assert caption in panel.locator("[data-oxygen-note]").inner_text()
        panel.locator("[data-window-view]").select_option("successive")
        assert "four subdivisions per axis" in panel.locator("[data-oxygen-note]").inner_text()
        print(entry,e["peak"])
        page.reload()
        page.evaluate("""values=>{
          const data=Uint16Array.from(values),dims=[24,4,4],scale={centres:[24,24,144]};
          const path=Array.from({length:24},(_,i)=>120+i);
          const trace=window.overlapTrace={nodes:path.map((_,step)=>({step})),comparison:{trials:[]}};
          const panel=routeInspector(data,dims,scale.centres,path,{trace,label:2},[],()=>{},
            (cells,k,...opts)=>routeOxygen(data,dims,scale,[],2,cells,k,...opts));
          panel.id="probe";
          document.body.append(panel);
          panel.querySelector("input").value=12;
          panel.querySelector("[data-solver]").value="overlap";
          panel.querySelector("[data-oxygen-route]").checked=true;
          panel.open=true;
        }""",grid.ravel().tolist())
        page.wait_for_function("()=>window.overlapTrace.oxygen || document.querySelector('#probe [data-oxygen-note]').textContent.includes('unavailable')")
        panel=page.locator("#probe")
        r=page.evaluate("()=>window.overlapTrace.oxygen")
        assert r,panel.locator("[data-oxygen-note]").inner_text()
        panel.locator("[data-window-view]").select_option("resolution")
        assert "2, 4 and 8 subdivisions" in panel.locator("[data-oxygen-note]").inner_text()
        assert r["stats"]["overlap"]["union"]["spatial"]["probe"]["status"]=="SOLVED"
        panel.locator("[data-window-view]").select_option("fineRoute")
        probe=r["stats"]["overlap"]["union"]["spatial"]["probe"]
        assert probe["covered"]==24
        assert "Joined grid · 24 of 24 positions" in panel.locator("[data-oxygen-note]").inner_text()
        assert "24 of 24 route positions" in panel.locator("[data-oxygen-note]").inner_text()
        panel.locator("[data-solver]").select_option("-1")
        page.wait_for_function("()=>window.overlapTrace.oxygen?.model==='source-route-probe-1'||document.querySelector('#probe [data-oxygen-note]').textContent.includes('unavailable')")
        note=panel.locator("[data-oxygen-note]").inner_text()
        assert "Source route · 24 of 24" in note,note
        assert "finest concentration" in note
        assert panel.locator("[data-window-view]").is_hidden()
        panel.locator("[data-solver]").select_option("-2")
        page.wait_for_function("()=>window.overlapTrace.oxygen?.batchLimit===24")
        assert "Source route · 24 of 24" in panel.locator("[data-oxygen-note]").inner_text()
        panel.locator("[data-solver]").select_option("overlap")
        page.wait_for_function("()=>window.overlapTrace.oxygen?.overlap")
        assert panel.locator("[data-window-view]").is_visible()
        page.reload()
        page.evaluate("""values=>{
          const data=Uint16Array.from(values),dims=[24,4,4],scale={centres:[6,6,16]};
          const path=Array.from({length:24},(_,i)=>120+i);
          const trace=window.overlapTrace={nodes:path.map((_,step)=>({step})),comparison:{trials:[]}};
          const panel=routeInspector(data,dims,scale.centres,path,{trace,label:2},[],()=>{},
            (cells,k,...opts)=>routeOxygen(data,dims,scale,[],2,cells,k,...opts));
          panel.id="probe";
          document.body.append(panel);
          panel.querySelector("input").value=12;
          panel.querySelector("[data-solver]").value="-1";
          panel.querySelector("[data-oxygen-route]").checked=true;
          panel.open=true;
        }""",grid.ravel().tolist())
        page.wait_for_function("()=>window.overlapTrace.oxygen || document.querySelector('#probe [data-oxygen-note]').textContent.includes('unavailable')")
        panel=page.locator("#probe")
        r=page.evaluate("()=>window.overlapTrace.oxygen")
        assert r,panel.locator("[data-oxygen-note]").inner_text()
        note=panel.locator("[data-oxygen-note]").inner_text()
        assert "1, 2 and 4 subdivisions per axis" in note and "Showing four per axis" in note,note
        assert r["stats"]["probe"]["fallback"]["requested"]==8
        assert r["stats"]["probe"]["levels"]==[1,2,4]
        assert "4 subdivisions" in r["display"]["quantity"]
        page.evaluate("""async ()=>{
          const bad=routeOxygen(new Uint8Array(8).fill(2),[2,2,2],{centres:[4,4,4]},[],2,[[0,0,0]],0,false,false,-1);
          try{await bad.result}catch(e){if(e.message.includes("Four subdivisions"))return;throw e}
          throw Error("Unsupported rate returned a field");
        }""")
        page.close()
    browser.close()


