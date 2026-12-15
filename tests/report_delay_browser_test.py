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
    assert "1/25" in panel.inner_text() and "313.1" in panel.inner_text()
    assert "Pending · week 20" in panel.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill("#reportDelay","169")
    assert page.is_disabled("#saveProjection") and "whole reporting delay" in panel.inner_text()
    page.fill("#reportDelay","6")
    page.fill("#elapsed","50")
    assert "4/7" in panel.inner_text()
    page.click("#stockHistory summary")
    page.check("#varyDemand")
    page.check("#shiftOn")
    page.click("#studyRun")
    page.fill("#reportDelay","8")
    assert "4/9" in panel.inner_text() and page.locator("#recentRows tr").count()==2
    with page.expect_download() as download:
        page.click("#saveProjection")
    r=json.loads(download.value.path().read_text())
    assert r["delays"]["maxHours"]==8 and r["study"]["shift"]["window"]==4
    assert page.evaluate("""r=>JSON.stringify(reportDelayStudy(surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice),r.delays.maxHours))===JSON.stringify(r.delays)""",r)
    assert page.locator("#backlogRows tr").count()==len(r["backlog"]["rows"])>1
    assert page.evaluate("""r=>JSON.stringify(forecastBacklog(surgePlan(r.input,access),r.replay,r.delays))===JSON.stringify(r.backlog)""",r)
    print([(b["route"],b["status"],b["independent"],b["shared"]) for b in r["backlog"]["rows"]])
    page.fill("#budget","0")
    assert "Unassigned" in panel.inner_text() and "4/7" not in panel.inner_text()
    assert not errors,errors
    browser.close()
    print("Mobile delay coverage, invalidation, unassigned history and exported forecast replay passed")
