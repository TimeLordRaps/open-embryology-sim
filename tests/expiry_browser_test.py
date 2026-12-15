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
    page.select_option("#expiryScenario","2")
    cells=page.locator("#expiryRows tr").nth(2).locator("td")
    assert cells.all_text_contents()==["Harbor burst","0 → 35","105 → 70","55"]
    assert "156" in page.inner_text("#expiryAudit")
    assert "Expired at sites · 35" in page.inner_text("#expiryAudit")
    adaptive=page.locator("#adaptiveRows tr").nth(2).locator("td")
    assert adaptive.all_text_contents()[1]=="35 → 35"
    page.fill("#freshLife","72")
    assert adaptive.all_text_contents()[1:]==["34 → 14","20","0","0","0"]
    assert page.locator("#adaptiveHistory tr").nth(3).locator("td").all_text_contents()[4:6]==["25","29"]
    page.fill("#freshLife","24")
    page.fill("#depotLife","13")
    assert "Expired in transit · 85" in page.inner_text("#expiryAudit")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveExpiry")
    data=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
        const {context:c,report:p}=r;
        const {ledger}=supplyReplay(c.selected,c.lanes,c.settings);
        const computed=replenish(c,p.percent,p.lag,p.options);
        return JSON.stringify(ledger)===JSON.stringify(c.ledger)&&
          JSON.stringify(computed)===JSON.stringify(p)&&
          JSON.stringify(expirationReplay(c,computed,r.result.life))===JSON.stringify(r.result)&&
          JSON.stringify(compareExpiration(c,computed,r.result.life))===JSON.stringify(r.comparison);
    }""",data)
    page.fill("#depotLife","10000")
    page.fill("#freshLife","10000")
    assert cells.all_text_contents()[1]=="0 → 0"
    page.fill("#localLife","0")
    assert page.is_disabled("#saveExpiry") and not page.is_disabled("#saveReplenish")
    page.fill("#localLife","24")
    page.fill("#delivery","")
    assert page.is_hidden("#expiryPanel") and page.is_disabled("#saveExpiry")
    page.fill("#delivery","25")
    page.click("#large")
    assert page.locator("#expiryRows tr").count()==8
    page.fill("#budget","0")
    assert page.is_hidden("#expiryPanel")
    assert not errors,errors
    print("Expiration replay, transit, mobile, export and invalidation passed")
    browser.close()
