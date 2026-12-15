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
    cells=page.locator("#recoveryRows tr").nth(2).locator("td")
    assert cells.all_text_contents()[1:3]==["33 → 44 → 33","12 → 0 → 11"]
    assert page.is_disabled("#reportedDelay") and page.input_value("#reportedDelay")=="17"
    page.uncheck("#exactNotice")
    page.fill("#reportedDelay","16")
    rows=page.locator("#estimateRows tr").nth(2).locator("td")
    assert rows.all_text_contents()[1]=="33 → 46"
    assert "Reported arrival hour 29 · actual arrival hour 30" in page.inner_text("#reportTiming")
    page.fill("#reportedDelay","49")
    assert page.is_disabled("#saveRecovery") and not page.is_disabled("#saveTransport")
    page.fill("#reportedDelay","0")
    assert cells.all_text_contents()[1]=="33 → 33 → 33"
    page.fill("#reportedDelay","16")
    page.fill("#noticeLag","16")
    assert "First eligible decision at hour 28" in page.inner_text("#noticeSummary")
    page.fill("#noticeLag","17")
    assert "First eligible decision at hour 32" in page.inner_text("#noticeSummary")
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
      return JSON.stringify(s)===JSON.stringify(r.shock)&&r.exact.reportedDelay===s.delay&&
        [r.space,r.service,r.exact].every((v,i)=>
        JSON.stringify(recoverRoute(c,forecast,r.caps,s,v.noticeLag,Boolean(i),v.reportedDelay))===JSON.stringify(v));
    }""",r)
    assert r["service"]["reportedDelay"]==16
    page.check("#exactNotice")
    assert rows.all_text_contents()[1]=="33 → 33"
    page.fill("#noticeLag","168")
    assert cells.all_text_contents()[1]=="33 → 33 → 33"
    page.fill("#noticeLag","")
    assert page.is_disabled("#saveRecovery") and not page.is_disabled("#saveTransport")
    page.fill("#noticeLag","0")
    page.fill("#tripDelay","49")
    assert page.is_hidden("#recoveryPanel") and page.is_disabled("#saveRecovery")
    page.fill("#tripDelay","20")
    page.click("#large")
    assert page.locator("#recoveryRows tr").count()==8
    assert not errors,errors
    print("Notification timing, mobile, export, invalidation and large preset passed")
    browser.close()
