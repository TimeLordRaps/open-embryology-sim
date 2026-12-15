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
    page.fill("#tripDelay","17")
    page.uncheck("#exactNotice")
    page.fill("#reportedDelay","16")
    page.check("#enableCorrection")
    assert "46 → 33" in page.inner_text("#correctionImpact")
    assert "hour 28" in page.inner_text("#correctionStatus")
    assert page.locator("#correctionHistory tr").nth(2).locator("td").all_text_contents()[2:4]==["0","12"]
    page.fill("#correctionLag","17")
    assert "46 → 46" in page.inner_text("#correctionImpact")
    assert "hour 32" in page.inner_text("#correctionStatus")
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
      return JSON.stringify(correction)===JSON.stringify(r.correction);
    }""",r)
    page.fill("#correctionEstimate","49")
    assert page.is_disabled("#saveRecovery") and not page.locator("#correctionImpact").count()
    page.uncheck("#enableCorrection")
    assert not page.is_disabled("#saveRecovery")
    page.check("#enableCorrection")
    page.fill("#correctionEstimate","0")
    page.fill("#noticeLag","168")
    assert "No later decision" in page.inner_text("#correctionStatus")
    page.fill("#tripDelay","49")
    assert page.is_hidden("#recoveryPanel") and page.is_disabled("#saveRecovery")
    assert not errors,errors
    print("Follow-up controls, timing boundaries, mobile layout, export and invalidation passed")
    browser.close()
