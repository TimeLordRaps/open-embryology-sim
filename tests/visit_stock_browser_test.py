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
    row=page.locator("#stockOutcomes tr").last
    assert row.locator("td").all_text_contents()==["30","Ridge","No pack","118 grams per litre"],errors
    assert page.locator("#visitLedger tr").count()==24
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    scan=page.inner_text("#projectionResult")
    page.fill("#visitLife","24")
    assert row.inner_text().count("No pack")==2
    assert page.inner_text("#projectionResult")==scan
    page.fill("#visitLife","0")
    assert not row.count() and "omits" in page.inner_text("#stockComparison")
    page.fill("#visitLife","5000")
    page.fill("#visitPacks","0")
    assert row.inner_text().count("No pack")==2
    page.fill("#visitPacks","6")
    page.click("#priorVisits summary")
    page.select_option("#priorbudget1","0")
    assert "Unassigned" in page.locator("#stockOutcomes tr").nth(1).inner_text()
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
       const out=surgePlan(r.input,access);
       const replay=surgeProjection(r.input,out,r.replay.choice);
       return JSON.stringify(visitStock(replay,out,r.stock.settings))===JSON.stringify(r.stock);
    }""",record)
    page.select_option("#visit","0")
    assert page.locator("#visitLedger tr").count()==6
    assert not errors,errors
    browser.close()
    print("Visit inventory controls, history changes, export replay and mobile layout passed")
