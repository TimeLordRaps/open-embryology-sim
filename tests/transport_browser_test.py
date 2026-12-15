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
    page.fill("#holdPercent","0")
    page.fill("#burstHour","25")
    page.fill("#freshLife","72")
    page.select_option("#tripScenario","2")
    assert "20 → 43" in page.inner_text("#tripChange")
    assert page.locator("#shockReceipts tr").nth(2).locator("td").all_text_contents()==["29","1","41","12","30"]
    assert len(page.locator("#transportResults polyline").get_attribute("points").split())==49
    page.fill("#tripDelay","17")
    assert "20 → 33" in page.inner_text("#tripChange")
    assert "24, 28" in page.inner_text("#tripSummary")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveTransport")
    record=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
      const c=r.context;
      const report=replenish(c,r.percent,r.lag,r.options);
      const compared=compareExpiration(c,report,r.life);
      const storage=storageReplay(c,compared,r.caps);
      const {forecast}=receivingComparison(c,report,r.life,storage);
      return JSON.stringify(travelShock(c,forecast,r.caps,r.shock.site,r.shock.departure,r.shock.delay))===JSON.stringify(r.shock);
    }""",record)
    page.select_option("#tripHour","24")
    page.select_option("#tripSite","Valley")
    assert "No packs departed" in page.inner_text("#tripSummary")
    page.fill("#tripDelay","49")
    assert page.is_disabled("#saveTransport") and not page.is_disabled("#saveStorage")
    page.fill("#tripDelay","48")
    page.fill("#spaceHarbor","1")
    assert page.is_hidden("#transportPanel") and page.is_disabled("#saveTransport")
    page.fill("#spaceHarbor","30")
    page.click("#large")
    assert page.locator("#shockRows tr").count()==8
    assert not errors,errors
    print("Transport curve, receipts, mobile, export, invalidation and large preset passed")
    browser.close()
