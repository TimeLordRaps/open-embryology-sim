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
    page.fill("#tripDelay","0")
    page.uncheck("#exactNotice")
    page.fill("#reportedDelay","16")
    assert "32 → 20" in page.locator("#receiptRows tr").nth(2).inner_text()
    page.fill("#receiptLag","11")
    assert "first usable at hour 24" in page.inner_text("#receiptStatus")
    page.fill("#receiptLag","12")
    assert "first usable at hour 28" in page.inner_text("#receiptStatus")
    page.check("#enableCorrection")
    assert "Receipt" in page.locator("#receiptHistory tr").nth(2).inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveRecovery")
    r=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
      const c=r.context;
      const report=replenish(c,r.percent,r.lag,r.options);
      const compared=compareExpiration(c,report,r.life);
      const storage=storageReplay(c,compared,r.caps);
      const {forecast}=receivingComparison(c,report,r.life,storage);
      const s=travelShock(c,forecast,r.caps,r.shock.site,r.shock.departure,r.shock.delay);
      const service=recoverRoute(c,forecast,r.caps,s,r.service.noticeLag,true,r.service.reportedDelay);
      const index=service.rows.findIndex(row=>row.label===r.scenario);
      const correction=correctionReplay(c,forecast,r.caps,s,service,index,r.correction.revised.followUp);
      const result=recoverRoute(c,forecast,r.caps,s,service.noticeLag,true,service.reportedDelay,
        correction.revised.followUp,r.confirmed.receiptLag);
      return JSON.stringify(result)===JSON.stringify(r.confirmed);
    }""",r)
    page.fill("#receiptLag","169")
    assert page.is_disabled("#saveRecovery") and not page.locator("#receiptHistory").count()
    page.fill("#receiptLag","0")
    assert not page.is_disabled("#saveRecovery")
    assert not errors,errors
    browser.close()
    print("Receipt browser checks passed")
