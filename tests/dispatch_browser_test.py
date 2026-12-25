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
    page.fill("#depot","100")
    page.fill("#holdPercent","50")
    row=page.locator("#dispatchRows tr").nth(2).locator("td")
    assert row.all_text_contents()[1]=="20 → 5 → 5"
    assert row.all_text_contents()[3:]==["18","3","8","0"]
    page.locator("#dispatchResults summary").nth(2).click()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveDispatch")
    data=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
      const ctx=r.context;
      const {ledger}=supplyReplay(ctx.selected,ctx.lanes,ctx.settings);
      return JSON.stringify(ledger)===JSON.stringify(ctx.ledger)&&
        JSON.stringify(stagedReplay(ctx,r.report.percent,r.report.lag))===JSON.stringify(r.report)&&
        JSON.stringify(stagedReplay(ctx,0,r.report.lag))===JSON.stringify(r.leftovers);
    }""",data)
    page.fill("#dispatchGap","0")
    assert page.is_disabled("#saveDispatch") and not page.is_disabled("#saveDemand")
    page.fill("#dispatchGap","8")
    page.fill("#burstHour","21")
    assert row.all_text_contents()[1].startswith("20 → 20 →")
    page.fill("#extraRequests","")
    assert page.is_hidden("#dispatchPanel") and page.is_disabled("#saveDispatch")
    page.fill("#extraRequests","500")
    page.click("#large")
    assert page.locator("#dispatchRows tr").count()==8
    page.fill("#budget","0")
    assert page.is_hidden("#dispatchPanel")
    assert not errors,errors
    print("Staged comparison, cutoff, mobile layout, export, large network and invalidation passed")
    browser.close()
