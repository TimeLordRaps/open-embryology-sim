import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.click('a[href="cohort.html"]')
    page.fill("#changedSites","1")
    page.click("#run")
    page.click("#runPeriods")
    panel=page.locator("#periodOutput")
    assert panel.locator("tbody tr").count()==6 and panel.locator("circle").count()==12,errors
    assert "3.76" in panel.inner_text() and "4.74" in panel.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert "At onset" in panel.locator("#delays article").last.inner_text()
    assert "Immediate" in panel.inner_text() and "Accumulated" in panel.inner_text()
    page.fill("#adaptiveCutoff","7")
    page.click("#runPeriods")
    assert page.is_disabled("#savePeriods") and "adaptive cutoff" in panel.inner_text()
    page.fill("#adaptiveCutoff","4")
    page.click("#runPeriods")
    assert "Delay · 1 period" in panel.locator("#delays article").last.inner_text()
    page.select_option("#periodSite","2")
    assert panel.locator("#delays").inner_text().count("No change")==4
    page.select_option("#periodSite","0")
    assert "1 test site" in panel.inner_text()
    with page.expect_download() as dl:
        page.click("#savePeriods")
    result=json.loads(dl.value.path().read_text())
    assert result["cutoff"]==4 and result["timing"][1]["noise"]["adaptive"]["delay"]==1
    assert page.evaluate("r=>JSON.stringify(periodStudy(r.options,r.duration,r.windowSize,r.cutoff))===JSON.stringify(r)",result)
    page.fill("#duration","5")
    assert page.is_disabled("#savePeriods") and not panel.inner_text()
    page.click("#runPeriods")
    assert "zero to four" in panel.inner_text()
    page.fill("#duration","1")
    page.check("#late")
    page.click("#run")
    page.click("#runPeriods")
    page.select_option("#periodSignal","growth")
    assert "No usable signal" in panel.inner_text() and not panel.locator("svg").count()
    assert panel.locator("#delays").inner_text().count("Incomplete")==4
    assert not errors,errors
    browser.close()
    print("Mobile six-period comparison, export replay, invalidation and missing signal passed")
