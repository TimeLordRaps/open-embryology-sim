import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    page.select_option("#person","1")
    page.select_option("#visit","0")
    assert page.is_disabled("#exportPaths")
    page.select_option("#visit","1")
    page.select_option("#spacing","4")
    assert page.locator("#pathChart tbody tr").count()==5
    summary=page.inner_text("#pathSummary")
    old=page.inner_text("#pathChart")
    page.fill("#pathIndex","2000")
    assert old!=page.inner_text("#pathChart") and summary==page.inner_text("#pathSummary")
    page.fill("#startSpread","5")
    page.fill("#rho","-0.6")
    assert summary!=page.inner_text("#pathSummary")
    with page.expect_download() as dl:
        page.click("#exportPaths")
    report=json.loads(dl.value.path().read_text())
    assert report.pop("selectedPath")==2000 and report["history"][-1]["week"]==18
    assert page.evaluate("r=>JSON.stringify(r)===JSON.stringify(wholePath(r.metric,r.history,r.step,r.seed,r.correlation,r.startSpread))",report)
    assert page.locator("#pathChart").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#visit","3")
    page.select_option("#spacing","6")
    assert page.locator("#pathChart tbody tr").count()==1
    page.select_option("#visit","0")
    assert page.is_disabled("#exportPaths") and not page.inner_text("#pathChart")
    assert not errors,errors
    print("Mobile path selection, export, one-visit rendering and rewind passed")
    browser.close()
