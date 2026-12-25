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
    page.fill("#otherRidge","1")
    assert row.inner_text().count("No pack")==2
    coverage=page.locator("#stockCoverage tr").last
    assert coverage.locator("td").all_text_contents()[1:]==["16","2","17 packs"]
    page.fill("#visitPacks","17")
    assert coverage.locator("td").all_text_contents()[:3]==["0","18","0"]
    page.fill("#visitPacks","16")
    assert coverage.locator("td").first.inner_text()!="0"
    page.fill("#visitLife","168")
    assert "No solution" in coverage.inner_text()
    page.fill("#otherInterval","0")
    assert not coverage.count() and "omits" in page.inner_text("#stockComparison")
    page.fill("#otherInterval","24")
    page.fill("#otherHarbor","2")
    page.fill("#otherValley","3")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert record["stock"]["settings"]["background"]=={"Harbor":2,"Valley":3,"Ridge":1}
    assert page.evaluate("""r=>{
       const out=surgePlan(r.input,access);
       const replay=surgeProjection(r.input,out,r.replay.choice);
       return JSON.stringify(visitStock(replay,out,r.stock.settings))===JSON.stringify(r.stock);
    }""",record)
    assert not errors,errors
    browser.close()
    print("Background demand, threshold, invalid inputs, mobile layout and export replay passed")
