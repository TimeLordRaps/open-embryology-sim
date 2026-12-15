import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.click("#stockHistory summary")
    page.check("#varyDemand")
    page.check("#shiftOn")
    page.click("#studyRun")
    rows=page.locator("#shiftRows tr")
    assert "week 26" in page.inner_text("#shiftTiming"),errors
    assert "1 → 42" in rows.last.inner_text()
    assert "18.9%" in page.locator("#shiftVisits tr").nth(2).inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert "42 → 44" in page.locator("#recentRows tr").last.inner_text()
    assert "1661 hours" in page.inner_text("#responseTime")
    page.fill("#recentWindow","0")
    assert not rows.count()
    page.click("#studyRun")
    assert "recent history" in page.inner_text("#studyResult")
    page.fill("#recentWindow","6")
    page.click("#studyRun")
    assert "1008 hours" in page.inner_text("#responseTime")
    assert "42 → 18" in page.locator("#recentRows tr").last.inner_text()
    with page.expect_download() as download:
        page.click("#saveProjection")
    r=json.loads(download.value.path().read_text())
    assert r["study"]["shift"]=={"site":"Ridge","tick":8,"chance":90,"window":6}
    assert page.evaluate("""r=>{
       const out=surgePlan(r.input,access),s=r.study;
       const replay=surgeProjection(r.input,out,r.replay.choice);
       return JSON.stringify(deliveryStudy(replay,out,r.stock.settings,r.ensemble.options,s.target,s.floors,s.cap,s.forecastChance,s.prior,s.shift))===JSON.stringify(s);
    }""",r)
    page.fill("#shiftTick","0")
    assert not rows.count()
    page.click("#studyRun")
    assert "whole interval" in page.inner_text("#studyResult")
    page.fill("#shiftTick","19")
    page.click("#studyRun")
    assert "after this review" in page.inner_text("#shiftTiming")
    page.uncheck("#shiftOn")
    page.click("#studyRun")
    assert not rows.count()
    assert not errors,errors
    browser.close()
    print("Demand change controls, mobile trace, invalidation and export reproduction passed")
