import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright
from label_stack import pack
import tifffile
import numpy as np
import sys,os

with TemporaryDirectory() as folder, sync_playwright() as driver:
    root=Path(folder)
    src=root/"synthetic.tif"
    dest=root/"test.oes"
    z,y,x=np.indices((40,64,80))
    labels=np.zeros(x.shape,dtype=np.uint16)
    labels[((x-40)/30)**2+((y-32)/24)**2+((z-20)/16)**2<1]=301
    labels[10:16,24:40,30:50]=7
    tifffile.imwrite(src,labels,photometric="minisblack")
    pack(src,dest)
    assert np.array_equal(np.fromfile(dest,dtype="<u2",offset=48).reshape(labels.shape),labels)
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":1060,"height":800})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    import hashlib,json
    p.click("#play")
    p.click("#reconstruct")
    assert p.is_hidden("#model") and p.text_content("#play")=="Play"
    p.set_input_files("#file",dest)
    p.select_option("#label","301",timeout=3000)
    assert p.is_visible("#surface canvas")
    if len(sys.argv)>1:p.screenshot(path=sys.argv[1]+".studio.png")
    def record():
        p.wait_for_timeout(350)
        with p.expect_download(timeout=3000) as event:
            p.click("#receipt")
        return json.loads(event.value.path().read_text())
    p.set_viewport_size({"width":390,"height":844})
    assert p.evaluate("document.documentElement.scrollWidth<=390")
    p.set_viewport_size({"width":1060,"height":800})
    report=record()
    assert report["packedFileSHA256"]==hashlib.sha256(dest.read_bytes()).hexdigest()
    assert report["reportedSourceSHA256"]==hashlib.sha256(src.read_bytes()).hexdigest()
    assert report["measurement"]["cubicMicrometres"] is None
    assert "sectionTrial" not in report
    p.click("#sectionTrial summary")
    p.locator("#sampleStats").filter(has_text="Label 301").wait_for(timeout=3000)
    p.select_option("#label","7")
    p.set_viewport_size({"width":390,"height":844})
    for axis,n in enumerate((80,64,40)):
        p.select_option("#sampleAxis",str(axis))
        p.locator("#sampleBudget").fill("3")
        p.locator("#sampleStart").fill(str(n-1))
        trial=record()["sectionTrial"]
        assert trial["axis"]=="XYZ"[axis] and trial["label"]==7
        profile=(labels==7).sum(axis=tuple(i for i in range(3) if i!=2-axis))
        indices=(np.arange(3)*n//3+n-1)%n
        assert trial["indices"]==indices.tolist()
        assert trial["cells"]==int(profile[indices].sum())
        assert trial["total"]==int(profile.sum())
        estimates=np.array([profile[(indices+i)%n].sum()*n/3 for i in range(n)])
        assert trial["misses"]==int((estimates==0).sum())
        np.testing.assert_allclose(trial["meanAbsolutePercent"],np.abs(estimates/profile.sum()-1).mean()*100)
        p.click("#sampleNext")
        saved=record()
        assert saved["cursor"]["indexXYZ"][axis] in indices
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.locator("#sampleBudget").fill("40")
    assert record()["sectionTrial"]["signedPercent"]==0
    replacement=root/"other.oes"
    replacement.write_bytes(dest.read_bytes())
    p.set_input_files("#file",replacement)
    p.locator("#viewer #sectionTrial:not([open])").wait_for(timeout=3000)
    assert "sectionTrial" not in record()
    p.set_viewport_size({"width":1060,"height":800})
    p.select_option("#label","7")
    p.click("#surface summary")
    for field,value in zip(p.locator("#surface input[type=number]").all(),["2","3","5"]):
        field.fill(value)
    p.fill("#surface input[type=text]","test grid")
    p.click("#illustrate")
    assert p.is_hidden("#local") and p.is_visible("#model")
    p.click("#reconstruct")
    m=record()["measurement"]
    assert (m["label"],m["squareMicrometres"],m["cubicMicrometres"])==(7,9120,57600)
    assert m["spacingSource"]=="test grid" and m["calibration"]=="USER_SUPPLIED_UNVERIFIED"
    assert m["comparison"] is None
    p.select_option("#contextLabel","301")
    def section_color():
        return p.locator("#sections canvas").first.evaluate(
            "c=>Array.from(c.getContext('2d').getImageData(35,30,1,1).data)")
    assert section_color()==[255,179,81,255]
    assert p.locator("#sections canvas").first.evaluate(
        "c=>c.getContext('2d').getImageData(40,30,1,1).data[1]")==45
    if len(sys.argv)>1:p.locator("#sections").screenshot(path=sys.argv[1]+".sections.png")
    pair=record()["measurement"]
    assert pair["comparison"]==dict(label=301,voxels=46247,sharedFacesXYZ=[192,240,640],sharedSquareMicrometres=9120)
    assert pair["cubicMicrometres"]==m["cubicMicrometres"]
    p.click("#oxygen summary")
    trial=record()["oxygenTrial"]
    assert trial["geometry"]["sharedArea"]==9120 and trial["geometry"]["selectionVolume"]==57600
    assert trial["geometry"]["contextVolume"]==46247*30
    assert trial["humanRequirements"]=="UNKNOWN"
    assert len(trial["trace"])==129 and trial["trace"][-1][1:]==trial["fine"]["remaining"]+trial["fine"]["consumed"]
    assert p.locator("#oxygen polyline").count()==2
    assert all(abs(sum(row[1:])-sum(trial["fine"]["initial"]))<1e-9 for row in trial["trace"])
    assert abs(trial["fine"]["residual"])<1e-9
    p.click("#sectionTrial summary")
    p.select_option("#sampleAxis","2")
    p.locator("#sampleBudget").fill("1")
    p.locator("#sampleStart").fill("0")
    missed=record()["sectionTrial"]["oxygen"]
    assert missed["status"]=="UNKNOWN" and "selected" not in missed
    p.locator("#sampleStart").fill("10")
    sampled=record()["sectionTrial"]["oxygen"]
    assert sampled["status"]=="SYNTHETIC" and sampled["selected"]["selectionVolume"]==384000
    assert "attomoles" in p.inner_text("#sampleOxygen")
    assert abs(sampled["selected"]["fine"]["residual"])<1e-8
    p.check("#contactEnabled")
    isolated=record()["sectionTrial"]["contact"]
    assert isolated["status"]=="UNKNOWN" and "adjacent" in isolated["reason"]
    p.check("#contactPairs")
    observed=record()["sectionTrial"]["contact"]
    assert observed["status"]=="SYNTHETIC" and observed["observation"]["planes"]==[10,11]
    assert observed["observation"]["faces"]==[64,80,0]
    assert observed["geometry"]["sharedArea"]==35200
    p.locator("#sampleStart").fill("39")
    assert record()["sectionTrial"]["contact"]["status"]=="UNKNOWN"
    p.locator("#sampleBudget").fill("40")
    matched=record()["sectionTrial"]["contact"]
    assert matched["geometry"]["sharedArea"]==9120 and matched["consumedChange"]==0
    assert record()["sectionTrial"]["oxygen"]["selected"]["consumedChange"]==0
    p.locator("#oxygen input").nth(4).press("Home")
    assert record()["sectionTrial"]["oxygen"]["selected"]["fine"]["netIntoSelection"]==0
    assert record()["sectionTrial"]["contact"]["fine"]["netIntoSelection"]==0
    p.click("#oxygen summary")
    p.locator("#sampleOxygen").filter(has_text="UNKNOWN").wait_for(timeout=3000)
    assert record()["sectionTrial"]["oxygen"]["status"]=="UNKNOWN"
    p.click("#oxygen summary")
    p.click("#sectionTrial summary")
    assert record()["oxygenTrial"]["fine"]["netIntoSelection"]==0
    if len(sys.argv)>1:p.locator("#oxygen").screenshot(path=sys.argv[1]+".oxygen.png")
    if len(sys.argv)>1:p.locator("#surface").screenshot(path=sys.argv[1]+".pair.png")
    p.select_option("#label","301")
    p.click("#sectionTrial summary")
    p.locator("#sampleBudget").fill("3")
    p.locator("#sampleStart").fill("8")
    p.click("#pathRun")
    path=record()["sectionTrial"]["path"]
    assert (path["lo"],path["hi"])==(8,21),path
    assert not path["reference"]["connected"] and path["lowerTie"]["connected"]
    assert path["reference"]["fine"]["fraction"]==0 and path["lowerTie"]["fine"]["fraction"]>0
    assert path["evidence"]["endpoints"]=="UNKNOWN"
    assert p.is_visible("#pathScene")
    assert "2 of 14 planes" in p.inner_text("#pathSceneStatus")
    assert "UNKNOWN" in p.inner_text("#pathSceneStatus")
    frame=lambda:p.locator("#pathCanvas").evaluate("e=>e.toDataURL()")
    original=frame()
    p.locator("#pathAngle").fill("120")
    assert original!=frame()
    p.locator("#pathAngle").fill("34")
    p.locator("#pathStep").press("End")
    assert "DISCONNECTED" in p.inner_text("#pathSceneStatus") and frame()!=original
    p.locator("#pathStep").press("Home")
    assert frame()==original
    p.set_viewport_size({"width":390,"height":844})
    assert p.evaluate("document.documentElement.scrollWidth<=390")
    p.set_viewport_size({"width":1060,"height":800})
    assert [x["plane"] for x in path["evidence"]["oneMore"]]==list(range(9,21))
    assert path["evidence"]["adaptive"][-1]["status"]=="DISCONNECTED"
    assert path["evidence"]["transport"]["upper"]>0
    assert path["evidence"]["adaptive"][-1]["transport"]["upper"]==0
    assert path["evidence"]["transport"]["staticMaximum"]["method"]=="FULL_FILL_WITNESS"
    assert path["evidence"]["transport"]["staticMaximum"]["pairedUpper"]<=path["evidence"]["transport"]["relaxedUpper"]
    assert path["evidence"]["transport"]["upper"]<=path["evidence"]["transport"]["staticMaximum"]["distanceUpper"]
    assert "both directions" in p.inner_text("#pathResult")
    assert "Filling all hidden cells" in p.inner_text("#pathResult")
    assert "Numerical range" in p.inner_text("#pathResult")
    assert "Cumulative replay" in p.inner_text("#pathResult")
    assert "end planes alone" in p.inner_text("#pathResult")
    assert path["shape"]["connected"] and "Signed distance" in p.inner_text("#pathResult")
    assert "disconnected" in p.inner_text("#pathResult")
    p.locator("#sampleBudget").fill("1")
    assert p.is_hidden("#pathScene")
    assert "path" not in record()["sectionTrial"]
    p.click("#pathRun")
    assert record()["sectionTrial"]["path"]["status"]=="UNKNOWN"
    p.click("#sectionTrial summary")
    assert section_color()==[49,210,185,255]
    assert record()["measurement"]["comparison"] is None
    assert record()["oxygenTrial"] is None and "UNKNOWN" in p.inner_text("#oxygen output")
    p.select_option("#contextLabel","7")
    assert record()["measurement"]["comparison"]["sharedFacesXYZ"]==[192,240,640]
    p.fill("#surface input[type=text]","")
    assert record()["measurement"]["comparison"]["sharedSquareMicrometres"] is None
    assert record()["oxygenTrial"] is None
    p.check("#assembly")
    p.select_option("#surfaceSensitivity select","sample")
    assert record()["measurement"]["assembly"]["sensitivity"]=="sample"
    canvas=p.locator("#surface canvas")
    def colors():
        return canvas.evaluate("""c=>{
          const d=c.getContext("2d").getImageData(0,0,600,400).data,colors=new Set();
          for(let i=0;i<d.length;i+=4)if(d[i+3])colors.add([d[i],d[i+1],d[i+2]].join(","));
          return [...colors]
        }""")
    assert "40,105,125" in colors() and len(colors())>3
    if len(sys.argv)>1:p.locator("#surface").screenshot(path=sys.argv[1]+".sensitivity.png")
    p.select_option("#surfaceSensitivity select","smooth")
    assert set(colors())<=set(["40,105,125","255,67,167","139,145,154"])
    p.select_option("#surfaceSensitivity select","")
    assert not p.inner_text("#surfaceStats")
    nested=np.zeros((40,40,40),dtype=np.uint16)
    nested[2:38,2:38,2:38]=1
    nested[6:34,6:34,6:34]=2
    nested[12:28,12:28,12:28]=3
    fixture=root/"nested.tif"
    tifffile.imwrite(fixture,nested,photometric="minisblack")
    pack(fixture,root/"nested.oes")
    p.set_input_files("#file",root/"nested.oes")
    p.locator("#assembly").check()
    p.locator("#surface canvas").click()
    assert p.input_value("#label")=="1"
    for depth,expected in [(32,"2"),(20,"3")]:
        p.locator("#depthLimit").evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}",depth)
        p.locator("#surface canvas").click()
        assert p.input_value("#label")==expected
    if len(sys.argv)>1:p.locator("#surface").screenshot(path=sys.argv[1]+".assembly.png")
    saved=record()
    cursor=saved["cursor"]
    x,y,z=cursor["indexXYZ"]
    assert z==19 and nested[z,y,x]==cursor["label"]==3
    assert cursor["samplingDisagreement"]==0 and cursor["smoothingChange"]==0
    assert [int(el.input_value()) for el in p.locator("#sections input").all()]==[z,y,x]
    selected=saved["measurement"]
    assert selected["voxels"]==4096 and selected["assembly"]["depthSlices"]==20
    p.locator("#depthLimit").press("End")
    assert record()["measurement"]["voxels"]==4096
    p.click("#network summary")
    assert record()["networkTrial"] is None
    p.locator("#surface summary").click()
    for field in p.locator("#surface input[type=number]").all():
        field.fill("1")
    p.fill("#surface input[type=text]","test grid")
    p.locator("#network section").last.locator("input").nth(1).press("End")
    p.locator("#network section").first.locator("input").last.evaluate("(e)=>{e.value=20;e.dispatchEvent(new Event('input',{bubbles:true}))}")
    trial=record()["networkTrial"]
    assert trial["selected"]==3 and trial["humanRequirements"]=="UNKNOWN"
    assert trial["view"]["depthSlices"]==20 and trial["excludedLabels"]==[0]
    assert p.locator("#network canvas").evaluate("""c=>{
      const pixels=c.getContext("2d").getImageData(0,0,600,400).data,colors=new Set();
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+3])colors.add(pixels.slice(i,i+3).join(","));
      return colors.size===3
    }""")
    assert [e["area"] for e in trial["fine"]["links"]]==[4704,1536]
    assert len(trial["fine"]["nodes"])==3
    assert abs(trial["fine"]["residual"])<1e-9
    assert trial["fine"]["nodes"][2]["net"]>0
    p.click("#transport > summary")
    p.locator("#transport output:not(:empty)").wait_for()
    assert p.locator("#transport > canvas").evaluate("""c=>c.getContext("2d").getImageData(0,0,600,400).data.some(v=>v>0)""")
    spatial=record()["transportTrial"]
    assert spatial, p.locator("#transport output").inner_text()
    trajectory=spatial["trajectory"]
    assert len(trajectory)==33 and spatial["frameIndex"]==32
    assert trajectory[0]["selectedAttomoles"]==4.096
    assert trajectory[-1]["selectedAttomoles"]==spatial["selectedRemaining"]
    selected_rate=p.locator("#transport input[type=number]").nth(3)
    selected_rate.fill("0.4")
    coupled_loss=record()["transportTrial"]
    assert coupled_loss["consumptionPerSecond"]==dict(selected=.4,others=.05)
    assert coupled_loss["selectedRemaining"]<spatial["selectedRemaining"]
    assert coupled_loss["consumed"]>spatial["consumed"]
    for sample in coupled_loss["trajectory"]:
        assert abs(sample["consumedAttomoles"]+sample["remainingAttomoles"]-coupled_loss["initial"])<1e-8
    assert coupled_loss["steps"]==4*spatial["steps"]
    p.locator("#transport [data-boundary]").click()
    assert record()["transportTrial"]["boundaryComparison"]["maximum"]==0
    selected_rate.fill("0.05")
    exchange=p.locator("#transport input[type=number]").nth(5)
    reservoir=p.locator("#transport input[type=number]").nth(6)
    exchange.fill("0.4")
    replenished=record()["transportTrial"]
    assert replenished["supplied"]>replenished["returned"]>0
    assert replenished["selectedRemaining"]>spatial["selectedRemaining"]
    for sample in replenished["trajectory"]:
        incoming=sample["suppliedAttomoles"]+replenished["initial"]
        accounted=sample["remainingAttomoles"]+sample["consumedAttomoles"]+sample["returnedAttomoles"]
        assert abs(incoming-accounted)<1e-8
    if len(sys.argv)>1:p.locator("#transport [data-timeline]").screenshot(path=sys.argv[1]+".reservoir.png")
    contact=p.locator("#transport [data-contact]")
    contact.select_option("2")
    limited=record()["transportTrial"]
    assert limited["contactLabel"]==2 and limited["contactCells"]==28**3-16**3
    assert abs(limited["supplied"]-.4*3*5*.001*limited["contactCells"])<1e-8
    volume=p.locator("#transport input[type=number]").nth(7)
    volume.fill("10000")
    finite=record()["transportTrial"]
    assert finite["reservoirInitial"]==30 and 0<finite["reservoirRemaining"]<30
    assert spatial["selectedRemaining"]<finite["selectedRemaining"]<limited["selectedRemaining"]
    assert abs(finite["combinedResidual"])<1e-8
    for snapshot in finite["trajectory"]:
        combined=snapshot["remainingAttomoles"]+snapshot["consumedAttomoles"]+snapshot["reservoirAttomoles"]
        assert abs(combined-finite["initial"]-30)<1e-8
    if len(sys.argv)>1:p.locator("#transport [data-timeline]").screenshot(path=sys.argv[1]+".finite.png")
    flow=p.locator("#transport input[type=number]").nth(8)
    inlet=p.locator("#transport input[type=number]").nth(9)
    flow.fill("5000")
    perfused=record()["transportTrial"]
    assert finite["selectedRemaining"]<perfused["selectedRemaining"]<limited["selectedRemaining"]
    assert abs(perfused["flowIn"]-75)<1e-9 and 0<perfused["flowOut"]<75
    for snapshot in perfused["trajectory"]:
        combined=snapshot["remainingAttomoles"]+snapshot["consumedAttomoles"]+snapshot["reservoirAttomoles"]
        assert abs(combined+snapshot["flowOutAttomoles"]-snapshot["flowInAttomoles"]-perfused["initial"]-30)<1e-8
    if len(sys.argv)>1:p.locator("#transport [data-timeline]").screenshot(path=sys.argv[1]+".flow.png")
    downstream=p.locator("#transport [data-downstream]")
    downstream.select_option("1")
    forward=record()["transportTrial"]
    assert forward["downstreamLabel"]==1 and forward["contactLabel"]==2
    for frame in forward["trajectory"]:
        stages=frame["stageAttomoles"]
        assert abs(stages["upstream"]+stages["downstream"]-frame["reservoirAttomoles"])<1e-10
    assert stages["transferred"]>0 and abs(forward["combinedResidual"])<1e-8
    if len(sys.argv)>1:p.locator("#transport [data-timeline]").screenshot(path=sys.argv[1]+".serial.png")
    contact.select_option("1")
    assert record()["transportTrial"] is None
    downstream.select_option("2")
    reverse=record()["transportTrial"]
    assert abs(reverse["selectedRemaining"]-forward["selectedRemaining"])>1e-6
    parallel=p.locator("#transport [data-parallel]")
    parallel.check()
    fraction=p.locator("#transport [data-branches] input[type=range]")
    fraction.fill("25")
    branched=record()["transportTrial"]
    assert branched["route"]=="parallel" and branched["firstFlowFraction"]==.25
    for frame in branched["trajectory"]:
        a,b=frame["stageAttomoles"]["branches"]
        assert abs(a["entered"]-.25*frame["flowInAttomoles"])<1e-10
        assert abs(a["exited"]+b["exited"]-frame["flowOutAttomoles"])<1e-10
        assert max(abs(a["residual"]),abs(b["residual"]))<1e-9
    if len(sys.argv)>1:p.locator("#transport [data-timeline]").screenshot(path=sys.argv[1]+".branches.png")
    slider=p.locator("#transport [data-frame]")
    arms=p.locator("#transport [data-arm]")
    assert "25%" in arms.first.inner_text() and "75%" in arms.last.inner_text()
    slider.press("Home")
    assert "15.000 attomoles" in arms.first.inner_text()
    slider.press("End")
    pressure=p.locator("#transport [data-pressure]")
    pressure.check()
    sections=p.locator("#transport [data-sections]")
    sections.check()
    assert record()["transportTrial"] is None
    sections.uncheck()
    assert flow.is_disabled() and fraction.is_disabled()
    hydraulic=record()["transportTrial"]
    assert np.isclose(hydraulic["firstFlowFraction"],4**4/(4**4+5**4))
    assert hydraulic["hydraulics"]["total"]==hydraulic["flowCubicMicrometresPerSecond"]
    assert np.isclose(hydraulic["flowIn"],hydraulic["hydraulics"]["total"]*5*3*.001)
    if len(sys.argv)>1:p.locator("#transport [data-tubes]").screenshot(path=sys.argv[1]+".pressure.png")
    tube_inputs=p.locator("#transport [data-tubes] input[type=number]")
    tube_inputs.nth(4).fill("5")
    equal=record()["transportTrial"]
    assert equal["firstFlowFraction"]==.5 and equal["flowIn"]>hydraulic["flowIn"]
    tube_inputs.first.fill("0")
    assert record()["transportTrial"]["flowIn"]==0
    tube_inputs.nth(4).fill("0")
    assert record()["transportTrial"] is None
    pressure.uncheck()
    assert record()["transportTrial"]["trajectory"]==branched["trajectory"]
    fraction.press("Home")
    isolated=record()["transportTrial"]["stageAttomoles"]["branches"][0]
    assert isolated["entered"]==isolated["exited"]==0 and isolated["toTissue"]>0
    parallel.uncheck()
    assert not arms.first.is_visible()
    assert record()["transportTrial"]["trajectory"]==reverse["trajectory"]
    downstream.select_option("0")
    contact.select_option("2")
    assert record()["transportTrial"]["trajectory"]==perfused["trajectory"]
    inlet.fill("0")
    assert record()["transportTrial"]["reservoirRemaining"]<finite["reservoirRemaining"]
    volume.fill("0")
    assert record()["transportTrial"] is None
    flow.fill("0")
    inlet.fill("3")
    assert record()["transportTrial"]["reservoirRemaining"] is None
    contact.select_option("3")
    assert record()["transportTrial"] is None
    contact.select_option("0")
    reservoir.fill("0")
    depleted=record()["transportTrial"]
    assert depleted["supplied"]==0 and depleted["returned"]>0
    assert depleted["selectedRemaining"]<spatial["selectedRemaining"]
    exchange.fill("0")
    reservoir.fill("3")
    volume.fill("10000")
    disconnected=record()["transportTrial"]
    assert disconnected["reservoirRemaining"]==30
    assert disconnected["steps"]==spatial["steps"]
    assert disconnected["selectedRemaining"]==spatial["selectedRemaining"]
    volume.fill("0")
    assert record()["transportTrial"]["trajectory"]==trajectory
    play=p.locator("#transport [data-replay]")
    image=p.locator("#transport > canvas")
    end_pixels=image.evaluate("c=>c.toDataURL()")
    slider.press("Home")
    assert record()["transportTrial"]["frameIndex"]==0
    assert image.evaluate("c=>c.toDataURL()")!=end_pixels
    play.click()
    from playwright.sync_api import expect
    expect(slider).not_to_have_value("0",timeout=5000)
    play.click()
    assert 0<int(slider.input_value())<32
    assert play.inner_text()=="Play trajectory"
    if len(sys.argv)>1:
        slider.press("Home")
        for _ in range(8):
            slider.press("ArrowRight")
        assert record()["transportTrial"]["frameIndex"]==8
        p.locator("#transport [data-timeline]").screenshot(path=sys.argv[1]+".trajectory.png")
    slider.press("End")
    assert image.evaluate("c=>c.toDataURL()")==end_pixels
    low,high=spatial["selectedRangeMicromolesPerLitre"]
    assert high>low and abs(spatial["residual"])<1e-9
    p.locator("#transport input").first.press("Home")
    assert record()["transportTrial"]["remaining"]==spatial["remaining"]
    compare=p.locator("#transport button").first
    compare.click()
    assert record()["transportTrial"]["gridComparison"]["status"]=="UNKNOWN"
    assert not slider.is_visible()
    p.click("#transport [data-return]")
    assert slider.is_visible() and "gridComparison" not in record()["transportTrial"]
    duration=p.locator("#transport input[type=number]").nth(2)
    duration.fill("1")
    assert "gridComparison" not in record()["transportTrial"]
    compare.click()
    check=record()["transportTrial"]["gridComparison"]
    assert check["steps"]==26 and check["maximum"]>check["rootMeanSquare"]>0
    assert all(0<=i<40 for i in check["worstCellXYZ"])
    assert record()["transportTrial"]["view"]=="difference"
    p.click("#transport [data-peak]")
    peak=record()["transportTrial"]
    assert peak["view"]=="maximumSlice"
    assert peak["probe"]["cellXYZ"]==check["worstCellXYZ"]
    assert peak["probe"]["absoluteChange"]==check["maximum"]
    assert peak["probe"]["label"]==int(nested[tuple(reversed(check["worstCellXYZ"]))])
    assert "unresolved" not in p.locator("#transport [data-probe]").inner_text()
    if len(sys.argv)>1:p.locator("#transport").screenshot(path=sys.argv[1]+".peak.png")
    p.click("#transport [data-toggle]")
    assert record()["transportTrial"]["view"]=="concentration"
    p.click("#transport [data-toggle]")
    p.locator("#transport > canvas").click()
    clicked=record()["transportTrial"]["probe"]
    assert clicked and abs(clicked["parent"]-clicked["childrenMean"])==clicked["absoluteChange"]
    duration.fill("0")
    assert play.is_disabled() and slider.is_disabled()
    compare.click()
    zero=record()["transportTrial"]
    assert zero["gridComparison"]["maximum"]==0
    assert p.locator("#transport [data-peak]").is_disabled()
    assert "all zero" in p.locator("#transport [data-scale]").inner_text()
    duration.fill("5")
    assert not p.locator("#transport [data-map]").is_visible()
    assert record()["transportTrial"]["probe"] is None
    other=p.locator("#transport input[type=number]").nth(1)
    other.fill("0.25")
    heterogeneous=record()["transportTrial"]
    assert heterogeneous["model"]=="synthetic-voxel-10" and heterogeneous["method"]=="heun"
    assert heterogeneous["diffusivitySquareMicrometresPerSecond"]==dict(selected=1,others=.25)
    assert heterogeneous["selectedRangeMicromolesPerLitre"][1]<high
    assert 0<heterogeneous["selectedDifference"]<spatial["selectedDifference"]
    assert abs(heterogeneous["selectedSealed"]-spatial["selectedSealed"])<1e-12
    boundary=p.locator("#transport [data-boundary]")
    boundary.click()
    moved=record()["transportTrial"]
    result=moved["boundaryComparison"]
    assert result["originalCells"]==16**3 and result["contractedCells"]==14**3
    assert result["expandedCells"]==16**3+6*16**2
    assert result["steps"]==heterogeneous["steps"] and result["maximum"]>0
    assert moved["selectedRemaining"]==heterogeneous["selectedRemaining"]
    p.click("#transport [data-peak]")
    probe=record()["transportTrial"]["probe"]
    assert abs(probe["expanded"]-probe["contracted"])==result["maximum"]
    if len(sys.argv)>1:p.locator("#transport").screenshot(path=sys.argv[1]+".boundary.png")
    import hashlib
    second=p.locator("#transport [data-second]")
    aligned=p.locator("#transport [data-aligned]")
    pair=p.locator("#transport [data-pair]")
    def load_annotation(data):
        tifffile.imwrite(root/"alternate.tif",data,photometric="minisblack")
        path=root/(hashlib.sha256(data.tobytes()).hexdigest()+".oes")
        pack(root/"alternate.tif",path)
        second.set_input_files(path)
        p.locator("#transport [data-aligned]:enabled").wait_for(timeout=3000)
        assert pair.is_disabled() and not aligned.is_checked()
        aligned.check()
        pair.click()
        comparison=record()["transportTrial"]["annotationComparison"]
        if "secondFileSHA256" in comparison:
            assert comparison["secondFileSHA256"]==hashlib.sha256(path.read_bytes()).hexdigest()
        return comparison
    changed=nested.copy()
    changed[12,12:28,12:28]=2
    paired=load_annotation(changed)
    assert paired["stats"]["changed"]==256 and paired["stats"]["shared"]==3840
    assert paired["stats"]["dice"]==2*3840/(4096+3840)
    assert paired["registration"]=="UNKNOWN" and paired["maximum"]>0
    p.click("#transport [data-peak]")
    probe=record()["transportTrial"]["probe"]
    assert abs(probe["original"]-probe["second"])==paired["maximum"]
    assert probe["secondLabel"]==int(changed[tuple(reversed(probe["cellXYZ"]))])
    aligned.uncheck()
    assert "annotationComparison" not in record()["transportTrial"]
    # A second annotation equal to the analytical one-layer contraction
    # must recover the inventory from the independent morphology path.
    contracted=nested.copy()
    contracted[contracted==3]=2
    contracted[13:27,13:27,13:27]=3
    actual=load_annotation(contracted)
    assert actual["originalRegionAttomoles"]["second"]==result["originalRegionAttomoles"]["contracted"]
    identical=load_annotation(nested)
    assert identical["maximum"]==0
    assert identical["screen"]["status"]=="AMBIGUOUS"
    assert identical["screen"]["alternativeMinima"]==47
    shifted=load_annotation(np.roll(nested,1,axis=2))
    assert shifted["status"]=="UNKNOWN" and shifted["screen"]["status"]=="REVIEW"
    assert shifted["screen"]["example"]==dict(axis=0,shift=1)
    assert shifted["screen"]["minimumMismatches"]==0
    warning=p.locator("#transport p[role=status]").first.inner_text()
    assert "Review alignment" in warning and "forward along its horizontal axis" in warning
    p.click("#transport fieldset details summary:text('Check paired landmarks')")
    points=p.locator("#transport [data-points]")
    points.fill("fit 2 2 2 3 2 2\nfit 5 2 2 6 2 2\nfit 2 5 2 3 5 2\ncheck 2 2 5 3 2 5")
    p.click("#transport [data-fit]")
    checked=record()["transportTrial"]["landmarkCheck"]
    assert checked["check"]["originalRootMeanSquare"]==1
    assert checked["check"]["rigidRootMeanSquare"]<1e-10
    assert not checked["applied"] and checked["secondFileSHA256"]==shifted["secondFileSHA256"]
    coverage=p.locator("#transport [data-coverage]")
    view=checked["coverage"]
    assert view["count"]==16**3 and view["worstCellXYZ"]==[27,27,27]
    assert np.isclose(view["maximum"],np.linalg.norm([25,25,22]))
    coverage.locator("canvas").click()
    probe=record()["transportTrial"]["landmarkCheck"]["coverage"]["probe"]
    assert probe["nearestPair"]==4
    assert np.isclose(probe["distance"],np.linalg.norm(np.array(probe["cellXYZ"])-[2,2,5]))
    coverage.locator("[data-other]").check()
    assert record()["transportTrial"]["landmarkCheck"]["coverage"]["worstCellXYZ"]==[28,27,27]
    coverage.locator("[data-training]").check()
    assert record()["transportTrial"]["landmarkCheck"]["coverage"]["role"]=="fit"
    if len(sys.argv)>1:coverage.screenshot(path=sys.argv[1]+".coverage.png")
    omit=coverage.locator("[data-omit]")
    omit.check()
    assert record()["transportTrial"]["landmarkCheck"]["coverage"]["status"]=="UNKNOWN"
    points.fill(points.input_value()+"\nfit 2 2 8 4 2 8")
    p.click("#transport [data-fit]")
    omit.check()
    coverage.locator("canvas").click()
    sensitivity=record()["transportTrial"]["landmarkCheck"]["coverage"]
    assert sensitivity["omissions"]==4 and sensitivity["role"]=="omission"
    assert sensitivity["probe"]["omittedPair"] in (1,2,3,5)
    assert sensitivity["maximum"]>=sensitivity["probe"]["distance"]>0
    if len(sys.argv)>1:coverage.screenshot(path=sys.argv[1]+".omission.png")
    propagate=p.locator("#transport [data-propagate]")
    propagate.click()
    coupled=record()["transportTrial"]["registrationComparison"]
    assert 0<coupled["included"]<coupled["original"] and coupled["maximum"]>0
    assert [r["omittedPair"] for r in coupled["records"]]==[None,1,2,3,5]
    assert all(abs(r["residualAttomoles"])<1e-8 for r in coupled["records"])
    p.click("#transport [data-peak]")
    q=record()["transportTrial"]["probe"]
    assert q["absoluteChange"]==coupled["maximum"] and q["omittedPair"] in (1,2,3,5)
    if len(sys.argv)>1:p.locator("#transport > canvas").screenshot(path=sys.argv[1]+".coupled.png")
    points.fill(points.input_value().replace("4 2 8","3 2 8"))
    assert "registrationComparison" not in record()["transportTrial"]
    p.click("#transport [data-fit]")
    omit.check()
    coverage.locator("canvas").click()
    exact=record()["transportTrial"]["landmarkCheck"]["coverage"]
    assert exact["maximum"]==0 and exact["colourMaximum"]==1e-6
    assert exact["probe"]["omittedPair"] is None
    propagate.click()
    pure=record()["transportTrial"]["registrationComparison"]
    assert pure["maximum"]==0 and pure["included"]==pure["original"]
    assert pure["records"][0]["selectedAttomoles"]==heterogeneous["selectedRemaining"]
    points.fill("fit 2 2 2 3 2 2")
    assert not coverage.is_visible()
    assert record()["transportTrial"]["landmarkCheck"] is None
    p.click("#transport [data-fit]")
    assert "UNKNOWN" in p.locator("#transport [data-residual]").inner_text()
    absent=nested.copy()
    absent[absent==3]=2
    assert load_annotation(absent)["status"]=="UNKNOWN"
    changed[0,0,0]=1
    assert load_annotation(changed)["status"]=="UNKNOWN"
    second.set_input_files(dest)
    assert pair.is_disabled()
    assert "annotationComparison" not in record()["transportTrial"]
    method,refine=p.locator("#transport select:not([data-contact]):not([data-downstream])").all()
    refine.select_option("2")
    assert record()["transportTrial"]["steps"]==2*heterogeneous["steps"]
    method.select_option("euler")
    legacy=record()["transportTrial"]
    assert legacy["method"]=="euler" and legacy["refine"]==2
    assert legacy["selectedRemaining"]!=heterogeneous["selectedRemaining"]
    method.select_option("heun")
    refine.select_option("1")
    other.fill("0")
    sealed=record()["transportTrial"]["selectedRangeMicromolesPerLitre"]
    assert sealed[0]==sealed[1]
    assert abs(record()["transportTrial"]["selectedDifference"])<1e-9
    other.fill("1")
    p.locator("#transport input[type=number]").first.fill("0")
    low,high=record()["transportTrial"]["selectedRangeMicromolesPerLitre"]
    assert low==high
    p.locator("#transport input[type=number]").first.fill("-1")
    assert record()["transportTrial"] is None
    p.locator("#network canvas").click()
    assert p.locator("#network tbody tr").nth(2).evaluate("row=>!!row.style.background")
    if len(sys.argv)>1:p.locator("#network").screenshot(path=sys.argv[1]+".network.png")
    p.fill("#surface input[type=text]","")
    assert record()["networkTrial"] is None and p.locator("#network tbody tr").count()==0
    checker=(np.indices((11,11,11)).sum(0)%2+1).astype("uint8")
    rods=np.full((20,24,32),3,np.uint16)
    rods[:,4:8,3:7]=1
    rods[10:,4:8,5:7]=3
    rods[:,12:18,20:26]=2
    tifffile.imwrite(root/"rods.tif",rods,photometric="minisblack")
    pack(root/"rods.tif",root/"rods.oes")
    p.set_input_files("#file",root/"rods.oes")
    p.select_option("#label","3",timeout=4000)
    p.locator("#surface summary").click()
    for field in p.locator("#surface input[type=number]").all():
        field.fill("1")
    p.fill("#surface input[type=text]","synthetic rods")
    p.click("#transport > summary")
    exchange.fill("0.4")
    contact.select_option("1")
    volume.fill("10000")
    downstream.select_option("2")
    parallel.check()
    pressure.check()
    sections.check()
    assert tube_inputs.nth(4).is_disabled()
    trial=record()["transportTrial"]
    assert trial,p.locator("#transport").inner_text()[-600:]
    assert np.isclose(trial["firstFlowFraction"],1/(1+36**2*(1/16**2+1/8**2)/2))
    assert trial["hydraulics"]["sectionProfiles"][0]["areasSquareMicrometres"]==[16]*10+[8]*10
    rows=trial["hydraulics"]["boundarySensitivity"]["rows"]
    assert rows[0]["status"]=="UNKNOWN" and rows[0]["reason"]=="A section disappears."
    assert np.isclose(rows[2]["firstConductanceFraction"],1/(1+16**2*(1/16**2+1/8**2)/2))
    stress=p.locator("#transport [data-stress]")
    stress.locator("summary").click()
    assert "7.32%" in stress.inner_text() and "UNKNOWN" in stress.inner_text()
    replay=stress.locator("[data-flow-replay]")
    replay.check()
    updated=record()["transportTrial"]
    assert updated["selectedRemaining"]==trial["selectedRemaining"]
    effects=[r["transport"] for r in updated["hydraulics"]["boundarySensitivity"]["rows"]]
    assert effects[0]["status"]=="UNKNOWN"
    assert all(e["status"]=="CALCULATED" for e in effects[1:]),effects
    assert any(abs(e["refinedDeltaAttomoles"])>1e-12 for e in effects[1:]),effects
    assert "step sensitivity" in stress.inner_text()
    print("Boundary replay",[(e.get("refinedDeltaAttomoles"),e.get("stepSensitivityAttomoles")) for e in effects])
    if len(sys.argv)>1:p.locator("#transport [data-tubes]").screenshot(path=sys.argv[1]+".section.png")
    assert stress.locator("[data-flow-map]").count()==3
    for i in [1,2,3]:
        stress.locator(f"[data-flow-map='{i}']").click()
        assert "orange" in p.inner_text("#transport [data-scale]")
        p.click("#transport [data-peak]")
        mapped=record()["transportTrial"]
        point=mapped["probe"]
        assert point["cellXYZ"]==effects[i]["spatial"]["worstCellXYZ"]
        assert abs(point["signedChange"])==effects[i]["spatial"]["maximum"]
        assert point["signedChange"]==point["changed"]-point["original"]
        assert point["stepSensitivity"]<=effects[i]["spatial"]["maximumStepSensitivity"]
        print("Flow peak",i,point)
        if i==2 and len(sys.argv)>1:
            p.locator("#transport > canvas").screenshot(path=sys.argv[1]+".flow.png")
    p.click("#transport [data-toggle]")
    assert "Matched original" in p.inner_text("#transport [data-scale]")
    p.click("#transport [data-return]")
    assert "flowComparison" not in record()["transportTrial"]
    sections.uncheck()
    assert stress.is_hidden() and not stress.locator("[data-results] p").count()
    assert tube_inputs.nth(4).is_enabled()
    assert "sectionProfiles" not in record()["transportTrial"]["hydraulics"]
    checker_path=root/"checker.tif"
    tifffile.imwrite(checker_path,checker,photometric="minisblack")
    pack(checker_path,root/"checker.oes")
    p.set_input_files("#file",root/"checker.oes")
    p.locator("#surface summary").click()
    for field in p.locator("#surface input[type=number]").all():
        field.fill("1")
    p.fill("#surface input[type=text]","synthetic checkerboard")
    p.click("#network summary")
    p.locator("#networkPages").wait_for(timeout=5000)
    assert p.locator("#network tbody tr").count()==100
    p.click("#networkPages button:last-child")
    assert p.locator("#network tbody td").first.inner_text()=="101"
    p.locator("#network section").last.locator("input").first.press("Home")
    dense=record()["networkTrial"]
    assert dense["params"]["a"]==0 and len(dense["fine"]["nodes"])==1331
    assert dense["model"]=="synthetic-closed-network-3"
    assert dense["geometry"]==dict(singletons=1331,singletonVolumeFraction=1,isolated=0,fragmentedLabels=2)
    assert dense["unresolved"]==sum(n["localChange"]>1e-4 for n in dense["fine"]["nodes"])
    p.select_option("#network select","512")
    assert record()["networkTrial"]["fine"]["steps"]==512
    assert "256 to 512 steps" in p.locator("#network output").inner_text()
    assert dense["fine"]["nodes"][100]["seedXYZ"]==[1,9,0]
    assert len(dense["fine"]["links"])==3630
    raw=nested.astype("uint8").tobytes()
    encoded=b"".join(bytes([128+len(raw[i:i+127])])+raw[i:i+127] for i in range(0,len(raw),127))+bytes([0])
    synthetic=root/"layers.am"
    header="""# AmiraMesh BINARY-LITTLE-ENDIAN 2.1
define Lattice 40 40 40
Parameters {
    Materials {
        Exterior {
            Id 1
        }
        Shell {
            Id 2
        }
    }
    CoordType "uniform"
}
Lattice { byte Labels } @1(HxByteRLE,%d)

# Data section follows
@1
"""%len(encoded)
    synthetic.write_bytes(header.encode()+encoded+bytes([10]))
    conflict=root/"conflict.am"
    conflict.write_bytes(synthetic.read_bytes())
    p.set_input_files("#file",conflict)
    p.locator("#status").filter(has_text="Material conflict").wait_for(timeout=3000)
    r=record()
    assert r["materialAudit"]["missing"]==[3] and r["declaredName"] is None
    assert p.is_hidden("#paletteControl") and r["paletteEvidence"] is None
    assert p.is_hidden("#omitExterior")
    extra=b"        Core {\n            Id 3\n        }\n"
    synthetic.write_bytes(conflict.read_bytes().replace(b"        Shell {",extra+b"        Shell {"))
    p.set_input_files("#file",synthetic)
    p.locator("#assembly").check()
    p.locator("#surface canvas").click()
    am=record()
    assert am["declaredName"]=="Shell" and am["measurement"]["assembly"]["hiddenExterior"]==[1]
    assert am["inputSHA256"]==hashlib.sha256(synthetic.read_bytes()).hexdigest()
    if len(sys.argv)>1:p.locator("#surface").screenshot(path=sys.argv[1]+".am.png")
    p.uncheck("#omitExterior")
    p.locator("#surface canvas").click()
    assert p.input_value("#label")=="1"
    p.click("#compare")
    inputs=p.locator("#specimens input")
    inputs.first.set_input_files(synthetic)
    second=root/"second.am"
    second.write_bytes(synthetic.read_bytes().replace(b"Core {",b"Temp {").replace(b"Shell {",b"Core {").replace(b"Temp {",b"Shell {"))
    inputs.last.set_input_files(second)
    p.select_option("#common","Shell",timeout=3000)
    p.locator("#specimens output").last.filter(has_text="Label 3").wait_for(timeout=3000)
    assert "Label 2" in p.locator("#specimens output").first.inner_text()
    p.click("#scanPairs")
    assert "1 touch in both" in p.inner_text("#pairSummary")
    assert "A 1536 · B 1536" in p.inner_text("#neighbors")
    p.select_option("#neighbors","0")
    assert "Amber label" in p.locator("#specimens output").first.inner_text()
    p.click("#stressPairs")
    p.locator("#stressSummary").filter(has_text="1 of 1").wait_for(timeout=3000)
    assert p.inner_text("#stressReadout").count("8/8 offsets")==2
    if len(sys.argv)>1:p.locator("#relations").screenshot(path=sys.argv[1]+".relations.png")
    p.select_option("#pairSensitivity select","sample")
    p.locator("#specimens output").last.filter(has_text="tested surface rays").wait_for(timeout=3000)
    assert all("0 of " in text for text in p.locator("#specimens output").all_text_contents())
    p.select_option("#pairSensitivity select","")
    p.click("#showAll")
    assert "Amber label" not in p.locator("#specimens output").first.inner_text()
    p.locator("#depthPair").press("Home")
    p.locator("#specimens output").last.filter(has_text="1 slice shown").wait_for(timeout=3000)
    p.locator("#depthPair").press("End")
    p.locator("#specimens output").last.filter(has_text="40 slices").wait_for(timeout=3000)
    assert "Hidden or missed" in p.locator("#specimens output").last.inner_text()
    if len(sys.argv)>1:p.locator("#pair").screenshot(path=sys.argv[1]+".pairview.png")
    # Rotate by a quarter turn and double resolution along every axis.
    grid=np.zeros((20,20,20),dtype="uint8")
    grid[8:12,8:12,8:12]=2
    grid[8:12,8:12,14:18]=3
    grid[8:12,14:18,8:12]=4
    grid[14:18,8:12,8:12]=5
    grid[3:6,3:6,3:6]=6
    for i,volume in enumerate([grid,np.kron(np.rot90(grid,axes=(1,2)),np.ones((2,2,2),dtype="uint8"))]):
        raw=volume.tobytes()
        packed=b"".join(bytes([128+len(raw[j:j+127])])+raw[j:j+127] for j in range(0,len(raw),127))+bytes([0])
        text=header.replace(str(len(encoded))+")",str(len(packed))+")").replace("40 40 40"," ".join(map(str,volume.shape)))
        text=text.replace("        Shell {","".join("        "+name+" {\n            Id "+str(k)+"\n        }\n" for k,name in enumerate(["Axis","Plane","Check","Witness"],3))+"        Shell {")
        path=root/f"rotated{i}.am"
        path.write_bytes(text.encode()+packed+bytes([10]))
        inputs.nth(i).set_input_files(path)
        p.locator("#specimens h2").nth(i).filter(has_text="Stage unknown").wait_for(timeout=3000)
    p.locator("#pair summary").first.click()
    def silhouettes():
        return p.locator("#specimens canvas").evaluate_all("cs=>cs.map(c=>Array.from(c.getContext('2d').getImageData(0,0,600,400).data).filter((x,i)=>i%4===3).join(''))")
    a,b=silhouettes()
    assert a!=b
    for i,name in enumerate(["Shell","Axis","Plane"]):
        p.locator("#anchors select").nth(i).select_option(name,timeout=3000)
    assert "0.0000 origin" in p.inner_text("#alignment")
    p.locator("#residualPanel summary").click()
    assert "Check · 0.0000" in p.inner_text("#residuals")
    a,b=silhouettes()
    assert a==b and "255" in a
    if len(sys.argv)>1:p.locator("#pair").screenshot(path=sys.argv[1]+".aligned.png")
    assert p.is_hidden("#pairOptions")
    p.click("#scanPairs")
    assert "10 in neither" in p.inner_text("#pairSummary")
    p.click("#stressPairs")
    p.locator("#stressSummary").filter(has_text="No original contacts").wait_for(timeout=3000)
    assert p.is_hidden("#pairOptions")
    p.check("#multiFit")
    assert "5 centers" in p.inner_text("#alignment") and "0.0000 training" in p.inner_text("#alignment")
    assert "Reflection comparison unavailable" in p.inner_text("#alignment"),p.inner_text("#alignment")
    assert p.locator("#residuals li").count()==5
    assert all(float(r.get_attribute("data-error"))<1e-10 for r in p.locator("#residuals li").all())
    a,b=silhouettes()
    assert a==b and "255" in a
    if len(sys.argv)>1:p.locator("#pair").screenshot(path=sys.argv[1]+".multi.png")
    p.locator("#influencePanel summary").click()
    assert p.locator("#influenceRows tr").count()==5
    assert p.locator("#influenceRows td").count()==20
    p.locator("#influenceRows button").first.click()
    assert p.input_value("#common")=="Axis"
    if len(sys.argv)>1:p.locator("#influencePanel").screenshot(path=sys.argv[1]+".influence.png")
    p.uncheck("#multiFit")
    assert "Reflection is diagnostic only" not in p.inner_text("#alignment")
    assert p.is_hidden("#influencePanel")
    p.locator("#anchors select").last.select_option("Axis")
    assert "unavailable" in p.inner_text("#alignment")
    assert p.is_hidden("#residualPanel") and not p.locator("#residuals li").count()
    # Break the equal-axis symmetry so reflected fits become identifiable.
    asymmetric=np.zeros_like(grid)
    asymmetric[8:12,8:12,8:12]=2
    asymmetric[8:12,8:12,13:17]=3
    asymmetric[8:12,12:16,8:12]=4
    asymmetric[14:18,8:12,8:12]=5
    asymmetric[3:6,3:6,5:8]=6
    raw=np.kron(np.rot90(asymmetric,axes=(1,2)),np.ones((2,2,2),dtype="uint8")).tobytes()
    payload=b"".join(bytes([128+len(raw[j:j+127])])+raw[j:j+127] for j in range(0,len(raw),127))+bytes([0])
    assert len(payload)==len(packed)
    changed=root/"asymmetric.am"
    changed.write_bytes(text.encode()+payload+bytes([10]))
    inputs.last.set_input_files(changed)
    p.locator("#specimens h2").last.filter(has_text="Stage unknown").wait_for(timeout=3000)
    p.check("#multiFit")
    p.locator("#alignment").filter(has_text="Reflection is diagnostic only").wait_for(timeout=3000)
    p.uncheck("#multiFit")
    assert "Reflection is diagnostic only" not in p.inner_text("#alignment")
    inputs.last.set_input_files(conflict)
    p.locator("#mappingControl").wait_for(timeout=3000)
    assert p.input_value("#mappingMode")=="numeric" and p.locator("#common option").count()==1
    assert p.locator("#mappingMode option[value=palette]").evaluate("o=>o.disabled && o.matches(':disabled')")
    p.select_option("#mappingMode","declared")
    assert "Hypothesis" in p.inner_text("#alignment")
    inputs.last.set_input_files(src)
    p.locator("#specimens h2").last.filter(has_text="Cannot").wait_for(timeout=3000)
    assert p.locator("#common option").count()==1
    p.click("#reconstruct")
    p.set_input_files("#file",src)
    p.locator("#status").filter(has_text="Cannot read stack").wait_for(timeout=3000)
    assert p.is_hidden("#receipt") and p.locator("#surface canvas").count()==0
    p.click('a[href="label_stack.html"]')
    p.wait_for_url(Path("pages/label_stack.html").resolve().as_uri(),wait_until="load")
    assert p.locator("#file").evaluate("e=>typeof e.onchange==='function'")
    p.set_input_files("#file",dest)
    p.select_option("#label","301",timeout=3000)
    assert p.inner_text("#count")==f"{(labels==301).sum()} voxels · cursor label 301"
    assert "UNKNOWN" in p.inner_text("#units")
    p.select_option("#label","7")
    assert "1072 exposed faces" in p.inner_text("#faces")
    for field,value in zip(p.locator("#surface input[type=number]").all(),["2","3","5"]):
        field.evaluate("(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))}",value)
    assert "UNKNOWN" in p.inner_text("#units")
    p.locator("#surface summary").click()
    p.fill("#surface input[type=text]","synthetic grid")
    assert "57600.0 cubic" in p.inner_text("#units")
    assert "9120.00 square" in p.inner_text("#units")
    p.select_option("#label","301")
    view=p.locator("#surface canvas")
    before=view.screenshot()
    p.locator("#surface input[type=range]").first.press("Home")
    assert view.screenshot()!=before
    if len(sys.argv)>1:view.screenshot(path=sys.argv[1])
    p.fill("#surface input[type=text]"," ")
    assert "UNKNOWN" in p.inner_text("#units")
    p.locator("input[type=range]").first.press("Home")
    assert p.inner_text("#count").endswith("label 0")
    p.locator("canvas").first.click(position={"x":20,"y":160})
    assert p.locator("main input[type=range]").last.input_value()!="40"
    bad=root/"truncated.oes"
    bad.write_bytes(dest.read_bytes()[:-1])
    dest=bad
    p.set_input_files("#file",dest)
    p.locator("#status").filter(has_text="Cannot read stack").wait_for(timeout=3000)
    assert p.is_hidden("#viewer") and not errors,errors
    browser.close()
    print("PASS")
