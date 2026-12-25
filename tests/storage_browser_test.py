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
    page.fill("#freshLife","72")
    page.select_option("#storageScenario","2")
    row=page.locator("#storageRows tr").nth(2).locator("td")
    assert row.all_text_contents()==["Harbor burst","34 → 38","14 → 28","28","33"]
    revised=page.locator("#receivingRows tr").nth(2).locator("td")
    assert revised.all_text_contents()[1:]==["33 → 0","28 → 20","8","0","0","0"]
    assert page.locator("#receivingTrips tr").first.locator("td").all_text_contents()==["12","Harbor","30","54","30","30","13"]
    page.locator("#spaceAudit summary").first.click()
    assert "63 spaces at hour 29" in page.inner_text("#spaceAudit")
    assert "92 used" in page.inner_text("#spaceAudit")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveStorage")
    data=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
      const {context:c}=r;
      const {ledger}=supplyReplay(c.selected,c.lanes,c.settings);
      const report=replenish(c,r.percent,r.lag,r.options);
      const compared=compareExpiration(c,report,r.life);
      return JSON.stringify(c.ledger)===JSON.stringify(ledger)&&
        JSON.stringify(storageReplay(c,compared,r.result.caps))===JSON.stringify(r.result)&&
        JSON.stringify(receivingComparison(c,report,r.life,r.result))===JSON.stringify(r.receiving);
    }""",data)
    page.click("#fitStorage")
    assert [page.input_value("#space"+s) for s in ["Harbor","Valley","Ridge"]]==["63","20","20"]
    assert row.all_text_contents()[1:]==["34 → 34","14 → 14","0","0"]
    page.fill("#spaceHarbor","62")
    assert row.all_text_contents()[4]=="1"
    page.fill("#spaceHarbor","4")
    assert page.is_disabled("#saveStorage") and not page.is_disabled("#saveExpiry")
    page.fill("#spaceHarbor","63")
    page.fill("#freshLife","")
    assert page.is_hidden("#storagePanel") and page.is_disabled("#saveStorage")
    page.fill("#freshLife","72")
    page.fill("#extraRequests","500")
    page.click("#large")
    assert page.locator("#storageRows tr").count()==8
    page.fill("#budget","0")
    assert page.is_hidden("#storagePanel")
    assert not errors,errors
    print("Capacity audit, threshold, mobile, export and invalidation passed")
    browser.close()
