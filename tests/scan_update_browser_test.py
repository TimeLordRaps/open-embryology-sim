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
    page.select_option("#profile","Clover")
    page.fill("#elapsed","50")
    page.fill("#reportDelay","6")
    page.fill("#scanSpread","5")
    page.check("#combineScans")
    score=page.locator("#visitScore")
    assert "0.48 / 1.29" in score.inner_text() and "4 of 7" in score.inner_text()
    assert "Unscored" in score.inner_text()
    page.fill("#elapsed","46")
    assert "Withheld reading" not in panel.inner_text() and "4 of 7" not in score.inner_text()
    page.fill("#elapsed","50")
    assert "Withheld reading · 295" in panel.inner_text()
    assert "Latest only ·" in panel.inner_text()
    assert "Lower gold · latest only" in panel.inner_text()
    panel.locator("details summary").nth(1).click()
    assert "Week 32 · reading 295" in panel.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveProjection")
    r=json.loads(download.value.path().read_text())
    assert r["delays"]["combine"]
    assert page.evaluate("""r=>{
      const d=r.delays;
      const replay=surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice);
      return JSON.stringify(reportDelayStudy(replay,d.maxHours,d.priorWeeks,d.shared,d.scanSpread,d.combine))===JSON.stringify(d)
    }""",r)
    page.uncheck("#combineScans")
    assert not panel.locator("details").count() and not score.count()
    assert not errors,errors
    browser.close()
    print("Visible scan traces, mobile width, export and toggle passed")
