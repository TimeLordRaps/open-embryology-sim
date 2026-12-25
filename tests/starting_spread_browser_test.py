import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    assert page.is_disabled("#exportSpread")
    page.select_option("#person","1")
    page.select_option("#visit","2")
    page.select_option("#spacing","6")
    baseline=page.inner_text("#scenarioRows")
    cells=page.locator("#spreadResult tbody tr").first.locator("td")
    original=cells.all_text_contents()
    assert original[1]==original[2]
    page.locator("#startSpread").fill("5")
    current=cells.all_text_contents()
    print(original,current)
    assert current[0]=="30" and current[3]=="24.10" and current[2]!=current[1]
    assert page.inner_text("#scenarioRows")==baseline
    assert page.locator("#spreadResult").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.locator("#rho").fill("-0.6")
    with page.expect_download() as download:
        page.click("#exportSpread")
    r=json.loads(download.value.path().read_text())
    assert r["startSpread"]==5 and r["correlation"]==-0.6 and r["history"][-1]["week"]==24
    assert page.evaluate("r=>JSON.stringify(startingExperiment(r.metric,r.history,r.step,r.seed,r.correlation,r.startSpread))===JSON.stringify(r)",r)
    page.locator("#rho").fill("0")
    page.locator("#startSpread").fill("0")
    assert cells.all_text_contents()==original
    page.select_option("#visit","0")
    assert page.is_disabled("#exportSpread")
    assert not errors,errors
    browser.close()
