from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,base64
with sync_playwright() as d:
    b=d.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport=dict(width=1080,height=900))
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/serial_growth.html").resolve().as_uri())
    require_panel("brain_atlas.js","Fetal brain atlas panel")  # the panel stays off without its CHN files
    def load(w):
        p.select_option("#atlasAge",str(w))
        p.click("#atlasLoad")
        p.wait_for_function("document.querySelector('#atlasStatus').textContent.includes('matched')",timeout=8000)
    p.select_option("#atlasCode","6")
    load(35)
    end=p.inner_text("#atlasMeasure").split(" · ")[1]
    p.click("#holdAtlas")
    load(33)
    start=p.inner_text("#atlasMeasure").split(" · ")[1]
    p.click("#atlasLargest")
    p.click("#checkEndpoints")
    assert "At least 46 grid cells" in p.inner_text("#endpointReport")
    assert p.is_visible("#contactContext")
    assert p.locator("#contactRows tr").count()==25
    assert ["2–6","34","489","0 / 489","22 / 489","13 / 489","21 / 489"] in p.locator("#contactRows tr").evaluate_all(
        "rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))")
    p.evaluate("contactHistory.companions[11]='wrong'")
    p.click("#checkEndpoints")
    assert ["2–6","34","489","0 / 489","22 / 489","UNKNOWN","UNKNOWN"] in p.locator("#contactRows tr").evaluate_all(
        "rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))")
    p.evaluate("contactHistory.companions[11]=brainCentres[34].companion")
    p.evaluate("delete contactHistory.rows[26].adjusted")
    p.click("#checkEndpoints")
    assert ["2–6","34","489","0 / 489","UNKNOWN","13 / 489","UNKNOWN"] in p.locator("#contactRows tr").evaluate_all(
        "rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))")
    p.evaluate("contactHistory.pins[0]='mismatch'")
    p.click("#checkEndpoints")
    assert p.is_hidden("#contactContext") and "history UNKNOWN" in p.inner_text("#endpointReport")
    p.click("#makeTime")
    assert p.input_value("#timeStep")=="34"
    mid=p.inner_text("#timeVolume")
    p.click("#makeSpatial")
    assert p.is_enabled("#timeStep") and p.is_visible("#spatialInfo")
    assert "proposed third labels" in p.inner_text("#timeVolume")
    p.check("#markSpatial")
    pixels=p.evaluate("""()=>{
        const c=document.querySelector('#timeSlice'),frame=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        return frame.filter((v,i)=>i%4===0&&v===255&&frame[i+1]===176&&frame[i+2]===35).length;
    }""")
    assert pixels>0 and f"· {pixels} differences" in p.inner_text("#timeVolume")
    midpoint=p.inner_text("#jointVolumes")
    for w,v in [(33,start),(35,end)]:
        p.locator("#timeStep").fill(str(w))
        assert "6 Cerebellum "+v.split()[0] in p.inner_text("#jointVolumes")
        assert "· 0 differences" in p.inner_text("#timeVolume")
    for w in ["33.5","34.5"]:
        p.locator("#timeStep").fill(w)
        assert midpoint!=p.inner_text("#jointVolumes")
        assert "deferred to midpoint" in p.inner_text("#timeVolume")
        assert "fewer deferred changes" in p.inner_text("#timeVolume")
    p.locator("#timeStep").fill("34")
    assert midpoint==p.inner_text("#jointVolumes")
    p.click("#originalReplay")
    assert p.is_enabled("#timeStep") and p.is_hidden("#spatialInfo")
    assert "disabled" in p.inner_text("#retryReport")
    original_midpoint=p.inner_text("#jointVolumes")
    original=int(p.inner_text("#replayReport").split("·")[1].split()[0])
    p.click("#makeReplay")
    assert p.inner_text("#jointVolumes")==original_midpoint
    assert "· 0 cells differ" in p.inner_text("#timeVolume")
    p.locator("#timeStep").fill("34.95")
    assert "· 37683 cells differ" in p.inner_text("#timeVolume")
    p.locator("#timeStep").fill("34")
    assert int(p.inner_text("#replayReport").split("·")[1].split()[0]) < original
    assert p.is_hidden("#timeTies") and p.is_visible("#replayInfo")
    assert "deferred" in p.inner_text("#replayReport")
    p.click("#peakDeferred")
    assert p.is_checked("#showDeferred")
    assert "previously deferred" in p.inner_text("#retryReport")
    marks=p.evaluate("""()=>{
        const c=document.querySelector('#timeSlice'),frame=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        return frame.filter((v,i)=>i%4===0&&v===255&&frame[i+1]===176&&frame[i+2]===35).length;
    }""")
    assert marks>0 and f"· {marks} deferred cells" in p.inner_text("#deferredSection")
    if "--replay" in sys.argv:
        print(base64.b64encode(p.locator("#timeLab").screenshot(type="jpeg",quality=40)).decode())
    state=p.evaluate("document.querySelector('#timeSlice').toDataURL()")
    for w,v in [(35,end),(33,start)]:
        p.locator("#timeStep").fill(str(w))
        assert "6 Cerebellum "+v.split()[0] in p.inner_text("#jointVolumes")
    p.locator("#timeStep").fill("34")
    assert state==p.evaluate("document.querySelector('#timeSlice').toDataURL()")
    p.click("#makeJoint")
    assert p.is_hidden("#replayInfo") and p.is_visible("#timeTies")
    joint=p.inner_text("#jointVolumes")
    assert "Joint interpolation" in p.inner_text("#timeVolume") and "9 Hippocampi" in joint
    if "--joint" in sys.argv:
        print(base64.b64encode(p.locator("#timeLab").screenshot(type="jpeg",quality=40)).decode())
    p.check("#timeTies")
    assert joint!=p.inner_text("#jointVolumes")
    for w,v in [(33,start),(35,end)]:
        p.locator("#timeStep").fill(str(w))
        assert "Original atlas endpoint" in p.inner_text("#timeVolume")
        assert "6 Cerebellum "+v.split()[0] in p.inner_text("#jointVolumes")
    p.click("#makeTime")
    assert p.is_hidden("#jointInfo") and p.inner_text("#timeVolume")==mid
    assert "Interpolated" in mid
    if "--view" in sys.argv:
        print(base64.b64encode(p.locator("#timeLab").screenshot(type="jpeg",quality=40)).decode())
    p.check("#timeTies")
    assert p.inner_text("#timeVolume")!=mid
    for w,v in [(33,start),(35,end)]:
        p.locator("#timeStep").fill(str(w))
        assert "Atlas endpoint · "+v+" · 0 tied cells" in p.inner_text("#timeVolume")
    p.select_option("#atlasCode","8")
    assert not p.is_visible("#timePreview")
    load(34)
    p.click("#makeTime")
    assert not p.inner_text("#endpointReport")
    assert p.input_value("#timeStep")=="34.5"
    load(30)
    assert p.is_disabled("#makeSpatial") and p.is_disabled("#makeReplay") and p.is_disabled("#makeJoint") and p.is_disabled("#makeTime") and not p.is_visible("#timePreview")
    p.click("#releaseAtlas")
    assert not p.is_visible("#timeLab") and not errors,errors
    b.close()
    print("PASS",mid)
