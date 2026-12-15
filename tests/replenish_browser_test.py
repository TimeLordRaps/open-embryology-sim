import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.fill("#depot","100")
    page.fill("#holdPercent","0")
    page.fill("#burstHour","25")
    row=page.locator("#replenishRows tr").nth(2).locator("td")
    print(row.all_text_contents())
    assert row.all_text_contents()==["Harbor burst","20 → 5 → 0","85 → 100 → 105"]
    page.select_option("#reviewScenario","2")
    history=page.locator("#reviewLog tbody tr")
    assert history.count()==12
    assert history.nth(3).locator("td").all_text_contents()[5:]==["20","20","29","20"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveReplenish")
    data=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
        const {context:c,report:p}=r;
        const {ledger}=supplyReplay(c.selected,c.lanes,c.settings);
        return JSON.stringify(ledger)===JSON.stringify(c.ledger)&&
          JSON.stringify(replenish(c,p.percent,p.lag,p.options))===JSON.stringify(p);
    }""",data)
    page.fill("#rounds","1")
    assert "outside" in page.inner_text("#reviewTiming")
    assert row.all_text_contents()[1]=="20 → 20 → 20"
    page.fill("#rounds","")
    assert page.is_disabled("#saveReplenish") and not page.is_disabled("#saveDispatch")
    page.fill("#rounds","24")
    page.fill("#extraRequests","500")
    page.click("#large")
    assert page.locator("#replenishRows tr").count()==8 and history.count()==72
    page.fill("#holdPercent","")
    assert page.is_hidden("#replenishPanel") and page.is_disabled("#saveReplenish")
    page.fill("#holdPercent","20")
    page.fill("#budget","0")
    assert page.is_hidden("#replenishPanel")
    assert not errors,errors
    print("Mobile replenishment, late burst, timing, export, 24 reviews and invalidation passed")
    browser.close()
