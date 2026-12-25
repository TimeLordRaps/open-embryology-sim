"""Check a cursor window against independent indexing and sparse diffusion."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
import json
import hashlib
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
import numpy as np
from interface_reference_test import atlas_patch, compare

if len(sys.argv)>1 and not sys.argv[1].endswith(".png"):
    raw=sys.stdin.buffer.read() if sys.argv[1]=="-" else Path(sys.argv[1]).read_bytes()
    digest,patch,center=atlas_patch(raw,True)
    _,wide=atlas_patch(raw,radius=16)
    name="local.am"
else:
    import struct
    z,y,x=np.indices((80,100,140))
    grid=np.where(x+y+z<160,3,7).astype("<u2")
    grid[0,0,0]=11
    raw=struct.pack(">4s",b"OES1")+struct.pack("<III",140,100,80)+bytes(32)+grid.tobytes()
    digest=hashlib.sha256(raw).hexdigest()
    center=[70,50,40]
    patch=grid[32:48,42:58,62:78]
    wide=grid[24:56,34:66,54:86]
    name="synthetic.oes"
labels,counts=np.unique(patch[patch>0],return_counts=True)
label=int(labels[counts.argmax()])
expected,exact=compare(digest,patch)
wide_field,wide_exact=compare("expanded",wide,label)
core=np.s_[8:24,8:24,8:24]
delta=np.abs(expected-wide_field[core])
exact_delta=np.abs(exact-wide_exact[core])
interior=np.s_[4:-4,4:-4,4:-4]
print("sparse maxima",exact_delta.max(),exact_delta[interior].max(),flush=True)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    p.click("#reconstruct")
    p.set_input_files("#file",dict(name=name,mimeType="application/octet-stream",buffer=raw))
    p.select_option("#label",str(label))
    def record():
        with p.expect_download() as d:
            p.click("#receipt")
        return json.loads(d.value.path().read_text())
    def move(position):
        for slider,value in zip(p.locator("#sections input").all(),position[::-1],strict=True):
            slider.evaluate("(s,n)=>{s.value=n;s.dispatchEvent(new Event('input'))}",value)
    move(center)
    p.click("#surface summary")
    for field,value in zip(p.locator("#surface input[type=number]").all(),["1","1.25","1.5"],strict=True):
        field.fill(value)
    p.fill("#surface input[type=text]","invented reference spacing")
    p.select_option("#transportWindow select","16")
    p.click("[data-capture]")
    p.click("#transport > summary")
    fields=p.locator("#transport > label > input[type=number]")
    fields.nth(0).fill("0.25")
    fields.nth(2).fill("1.5")
    if name.endswith(".am"):
        audit=record()["atlasScale"]
        assert audit["physicalUnit"]=="UNKNOWN" and audit["activeAssumption"] is None
        # Grid size and bounding-box span are read from the file's own header, and the Table S1
        # depth from data/derived/table_s1.js (build_local_data.py): values of sources whose
        # licence is not cleared are not written here. Section thickness (15 and 12 micrometres)
        # is cited from O'Rahilly and Mueller 1987 (docs/grounding_sources.md section 15).
        import amira_header
        from local_data import derived_json, check_pin
        dims,span=list(amira_header.lattice(raw)),amira_header.span(raw)
        thickness={836:15,9226:12}[audit["specimen"]]
        table_s1=derived_json("table_s1.js")
        depth=next(v for k,v in table_s1.items() if k.endswith("-"+str(audit["specimen"])))["depth"]
        assert audit["sectionMicrometres"]==thickness
        assert "volumeAudit" not in record() and p.is_hidden("#volumeAudit")
        p.check("#paletteToggle")
        audit_record=record()
        assert p.is_visible("#volumeAudit") and audit_record["atlasScale"]["activeAssumption"] is None
        comparison=audit_record["volumeAudit"]
        assert comparison["independentCalibration"]=="UNKNOWN"
        assert len(comparison["rows"])==10
        heart=comparison["compartments"]["heart"]
        renal=comparison["compartments"]["renal"]
        assert heart["status"]=="CONDITIONAL" and heart["sum"]==heart["total"]
        assert renal["status"]==("CONDITIONAL" if audit["specimen"]==836 else "UNKNOWN")
        for group in [heart,renal]:
            if group["status"]=="UNKNOWN":continue
            assert group["voxels"]==sum(t["voxels"] for t in group["parts"])
            np.testing.assert_allclose(sum(t["excessCells"] for t in group["parts"]),group["voxels"]-group["target"],atol=1e-9)
            print("scope",group["cell"],group["differencePercent"],[(t["cell"],round(t["excessCells"])) for t in group["parts"]],flush=True)
        for row in comparison["rows"]:
            assert row["status"]=="CONDITIONAL",row
            implied=row["impliedSquarePitchMicrometres"]
            np.testing.assert_allclose(implied**2*audit["centres"][2]*row["voxels"],row["value"],rtol=1e-12)
            for mode in ["centres","edges","publishedDepth"]:
                expected_volume=np.prod(audit[mode])*row["voxels"]
                np.testing.assert_allclose(row["differencePercent"][mode],100*(expected_volume/row["value"]-1),atol=1e-10)
        print("audit",[(r["cell"],round(r["differencePercent"]["centres"],5)) for r in comparison["rows"]],flush=True)
        if len(sys.argv)>2:p.locator("#volumeAudit").screenshot(path=sys.argv[2]+".volumes.png")
        # Region counts are computed from the atlas file (licence not cleared): for each organ, its
        # label, components, largest-region cells, one-layer eroded and dilated cells and whether
        # one layer brackets the target are compared with a SHA-256 pin for the specimen.
        shapes=[]
        for organ in ["Mesonephros","Myocardium"]:
            candidate=next(r["label"] for r in comparison["rows"] if r["name"]==organ)
            p.click(f"[data-shape='{candidate}']")
            panel=p.locator(f"[data-shape-result='{candidate}']")
            entries=record()["volumeAudit"]["rows"]
            shape=next(r["shape"] for r in entries if r["label"]==candidate)
            shapes.append([candidate,shape["components"],shape["largest"][0]["cells"],shape["eroded"],shape["dilated"],
                           shape["oneLayerBracketsTarget"]])
            print("shape",candidate,shape["relativeDifferencePercent"],shape["largestOnlyDifferencePercent"],flush=True)
            if len(sys.argv)>2:panel.screenshot(path=sys.argv[2]+str(candidate)+".png")
            panel.locator("button").first.click()
            picked=record()
            assert picked["cursor"]["indexXYZ"]==shape["largest"][0]["indexXYZ"]
            assert picked["cursor"]["label"]==picked["measurement"]["label"]==candidate
            by_label={c["label"]:c for c in shape["contacts"]}
            print("scope",candidate,[(k,sum(c["facesXYZ"])) for k,c in by_label.items()],flush=True)
            neighbour=max((c for c in shape["contacts"] if c["label"]!=0),key=lambda c:sum(c["facesXYZ"]))
            panel.locator(f"[data-neighbour='{neighbour['label']}']").click()
            contact=record()
            assert contact["cursor"]["indexXYZ"]==neighbour["insideXYZ"]
            assert contact["measurement"]["comparison"]["label"]==neighbour["label"]
            assert contact["measurement"]["comparison"]["sharedFacesXYZ"]==neighbour["facesXYZ"]
        check_pin(shapes,{836:"2f04a89938df0393badb55b43842f77d5cc27f3349e5e1eff0b7118e5fcdb622",
                          9226:"9e8d59250a3c0f2ee772911b411b30237eba8e6a3b052c123b32230b71988812"}[audit["specimen"]],
                  "region counts")
        p.select_option("#label",str(label))
        move(center)
        p.uncheck("#paletteToggle")
        assert p.is_hidden("#volumeAudit") and "volumeAudit" not in record()
        publication=audit["publication"]
        assert publication["capturedSections"]==dims[2]
        assert publication["calculatedDepthMicrometres"]==depth
        assert publication["samplingStride"]==publication["fileDepthMapping"]=="UNKNOWN"
        for mode,offset in [("centres",1),("edges",0),("publishedDepth",1)]:
            p.click(f"#atlasScale [data-use='{mode}']")
            result=record()
            m=result["measurement"]
            candidate=np.array(span)/(np.array(dims)-offset)
            if mode=="publishedDepth":
                candidate[2]=depth
                assert "Table S1" in m["spacingSource"]
                np.testing.assert_allclose(m["cubicMicrometres"]/centre_volume,
                    1+audit["volumeChangePercentFromCentres"]/100,rtol=1e-12)
            if mode=="centres":
                centre_volume=m["cubicMicrometres"]
            assert result["atlasScale"]["activeAssumption"]==mode
            assert m["calibration"]=="HYPOTHETICAL_FILE_UNITS"
            np.testing.assert_allclose(m["spacingMicrometresXYZ"],candidate,rtol=1e-12)
            np.testing.assert_allclose(m["cubicMicrometres"],m["voxels"]*np.prod(candidate),rtol=1e-12)
            trial=result["transportTrial"]
            assert trial and trial["window"]["originXYZ"]==[n-8 for n in center]
            np.testing.assert_allclose(trial["initial"],np.where(patch==label,1,np.where(patch,3,0)).sum()*.001*np.prod(candidate),rtol=1e-12)
            print("hypothesis",mode,candidate,"inventory",trial["selectedRemaining"],flush=True)
            if len(sys.argv)>2 and mode=="publishedDepth":
                p.locator("#atlasScale").screenshot(path=sys.argv[2])
        p.click("#atlasScale [data-clear-scale]")
        restored=record()
        assert restored["atlasScale"]["activeAssumption"] is None
        assert restored["measurement"]["spacingMicrometresXYZ"]==[1,1.25,1.5]
        assert restored["measurement"]["spacingSource"]=="invented reference spacing"
    else:
        assert p.locator("#atlasScale").count()==0 and "atlasScale" not in record()
    saved=record()
    assert saved["inputSHA256"]==digest
    trial=saved["transportTrial"]
    assert trial,p.inner_text("#transport")[-350:]
    origin=[n-8 for n in center]
    assert trial["window"]["originXYZ"]==origin
    selected=patch==label
    factor=.001*1.25*1.5
    measured=trial["selectedRemaining"]
    assert abs(measured-expected[selected].sum()*factor)<1e-10
    assert abs(measured-exact[selected].sum()*factor)<.01*selected.sum()*factor
    if name.endswith(".oes") and len(sys.argv)>1:
        p.locator("#transportWindow").screenshot(path=sys.argv[1])
    print("source origin",origin,"selected label",label,"cells",selected.sum(),
          "inventory",measured,"sparse reference",exact[selected].sum()*factor,flush=True)
    p.click("#transport [data-window-test]")
    check=record()["transportTrial"]["windowComparison"]
    assert check["expandedOriginXYZ"]==[v-8 for v in origin],check
    assert check["expandedDimensionsXYZ"]==[32]*3
    assert check["steps"]==trial["steps"]
    assert abs(check["maximum"]-delta.max())<1e-12
    assert abs(check["interior"]["maximum"]-delta[interior].max())<1e-12
    assert check["interior"]["count"]==np.count_nonzero(patch[interior])
    assert abs(check["originalRegionAttomoles"]["expanded"]-wide_field[core][selected].sum()*factor)<1e-10
    print("window maxima",check["maximum"],check["interior"],flush=True)
    p.click("#transport [data-peak]")
    trial=record()["transportTrial"]
    assert trial["probe"]["absoluteChange"]==check["maximum"]
    assert trial["probe"]["sourceCellXYZ"]==check["sourceWorstCellXYZ"]
    if name.endswith(".oes") and len(sys.argv)>1:
        p.locator("#transport > canvas").screenshot(path=sys.argv[1]+".map.png")
    p.click("#transport [data-expand]")
    final=record()["transportTrial"]["windowComparison"]
    adaptive=final["adaptive"]
    print("adaptive",adaptive,flush=True)
    assert adaptive["status"]=="WITHIN_TOLERANCE"
    history=adaptive["history"]
    assert final["steps"]==adaptive["fineSteps"]==64 and adaptive["coarseSteps"]==32
    assert "time refinement" in p.inner_text("[data-history]")
    assert all(max(r["temporalMaximum"],r["coarseChangeFromPrevious"])<=.001 for r in history[-2:])
    assert adaptive["cellSteps"]==96*(16**3+sum(np.prod(r["dimensionsXYZ"]) for r in history))
    assert len(history)==(3 if exact_delta[interior].max()>.001 else 2)
    assert abs(history[0]["changeFromPrevious"]-exact_delta[interior].max())<2e-5
    assert abs(history[0]["changeFromPrevious"]-exact_delta[interior].max())<abs(delta[interior].max()-exact_delta[interior].max())
    assert history[-1]["changeFromOriginal"]==final["interior"]["maximum"]
    assert history[-1]["dimensionsXYZ"]==final["expandedDimensionsXYZ"]
    assert all(r["changeFromPrevious"]<=.001 for r in history[-2:])
    if name.endswith(".oes") and len(sys.argv)>1:
        p.locator("#transport [data-adapt]").screenshot(path=sys.argv[1]+".adaptive.png")
    if name.endswith(".oes"):
        p.fill("#transport [data-tolerance]","0.0001")
        p.click("#transport [data-expand]")
        refined=record()["transportTrial"]["windowComparison"]["adaptive"]
        assert refined["status"]=="UNKNOWN" and "budget" in refined["reason"],refined
        assert refined["fineSteps"]==128 and len(refined["levels"])==2
        assert refined["cellSteps"]==96*(16**3+32**3+48**3+64**3)+128*(16**3+32**3+48**3)
        assert refined["history"][-1]["dimensionsXYZ"]==[48]*3
        assert "64 → 128" in p.inner_text("[data-history]")

    p.fill("#transport [data-tolerance]","0")
    assert "windowComparison" not in record()["transportTrial"]
    p.click("#transport [data-expand]")
    assert record()["transportTrial"]["windowComparison"]["status"]=="UNKNOWN"
    p.fill("#transport [data-tolerance]","0.001")
    p.click("#transport [data-boundary]")
    p.click("#transport [data-peak]")
    trial=record()["transportTrial"]
    point=trial["probe"]
    assert point["sourceCellXYZ"]==[a+b for a,b in zip(point["cellXYZ"],origin)]
    assert point["sourceCellXYZ"]==trial["boundaryComparison"]["sourceWorstCellXYZ"]
    assert point["label"]==patch[tuple(point["cellXYZ"][::-1])]
    if name.endswith(".oes"):
        move([0,99,60])
        assert record()["transportTrial"]["window"]["originXYZ"]==origin
        p.click("[data-capture]")
        fields.nth(0).fill("0.25")
        fields.nth(2).fill("1.5")
        p.fill("#transport [data-tolerance]","0.0001")
        p.click("#transport [data-expand]")
        refined=record()["transportTrial"]["windowComparison"]["adaptive"]
        assert refined["status"]=="WITHIN_TOLERANCE" and refined["fineSteps"]>64,refined
        if len(sys.argv)>1:p.locator("#transport [data-adapt]").screenshot(path=sys.argv[1]+".refined.png")
        move([0,0,0])
        p.click("[data-capture]")
        p.select_option("#label","7")
        assert record()["transportTrial"] is None
        p.select_option("#label","3")
        assert record()["transportTrial"]["window"]["originXYZ"]==[0,0,0]
        p.click("#transport [data-window-test]")
        corner=record()["transportTrial"]["windowComparison"]
        assert corner["expandedDimensionsXYZ"]==[24]*3
        assert corner["interior"]["count"]==12**3
        # An isolated unlike cell at the source corner can diffuse across the cut.
        assert corner["maximum"]>0
        fields.nth(0).fill("0")
        fields.nth(1).fill("0")
        p.click("#transport [data-window-test]")
        corner=record()["transportTrial"]["windowComparison"]
        assert corner["maximum"]==0 and corner["worstCellXYZ"] is None
        assert p.locator("#transport [data-peak]").is_disabled()
        fields.nth(7).fill("100")
        p.click("#transport [data-window-test]")
        rejected=record()["transportTrial"]["windowComparison"]
        assert rejected["status"]=="UNKNOWN" and "reservoir" in rejected["reason"]
        assert p.locator("#transport [data-map]").is_hidden()
        p.click("[data-whole]")
        assert record()["transportTrial"] is None
    assert not errors,errors
    browser.close()
print("PASS")
