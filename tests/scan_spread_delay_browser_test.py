import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.click("#scanDelays summary")
    panel=page.locator("#delayResults")
    page.fill("#elapsed","50")
    page.fill("#reportDelay","6")
    page.fill("#scanSpread","5")
    assert panel.locator("svg line").count()==4
    assert "Fixed scan" in panel.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveProjection")
    r=json.loads(download.value.path().read_text())
    assert r["delays"]["scanSpread"]==5
    assert page.evaluate("""r=>{
      const d=r.delays;
      const replay=surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice);
      return JSON.stringify(reportDelayStudy(replay,d.maxHours,d.priorWeeks,d.shared,d.scanSpread))===JSON.stringify(d)
    }""",r)
    page.fill("#scanSpread","10.1")
    assert page.is_disabled("#saveProjection") and "Choose a scan spread" in panel.inner_text()
    page.fill("#scanSpread","2.5")
    assert not page.is_disabled("#saveProjection")
    page.fill("#priorDelayWeeks","16")
    # The band chart (selected-schedule intervals) is suppressed when no week
    # is fully covered; the separate futures projection chart legitimately remains.
    assert not panel.locator('svg[aria-label^="Selected schedule intervals"]').count()
    assert "Unavailable" in panel.inner_text()
    assert not errors,errors
    browser.close()
    print("Scan spread control, invalidation, mobile and replay passed")
