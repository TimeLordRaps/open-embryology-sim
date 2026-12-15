import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.click('a[href="cohort.html"]')
    page.set_default_timeout(20000)
    page.fill("#resSites","3")
    page.fill("#resVariation","6")
    page.fill("#resSlots","12")
    page.set_default_timeout(30000)
    page.click("#runOutage")
    page.locator("#saveOutage:enabled").wait_for()
    output=page.locator("#outageOutput")
    assert "478 of 512" in output.inner_text() and "600 credits" in output.inner_text(),errors
    assert "448 of 512" in output.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as dl:
        page.click("#saveOutage")
    r=json.loads(dl.value.path().read_text())
    assert r["outage"]["packLoss"]==50 and len(r["grid"])==81
    assert page.evaluate("""r=>{
      const p=r.periodSettings;
      const s=periodStudy(r.sequenceOptions,p.duration,p.windowSize,p.cutoff);
      const g=disruptionSearch(s,r.settings,r.step,r.required,r.costs,r.outage);
      let x;
      do{x=g.next()}while(!x.done);
      return JSON.stringify(x.value)===JSON.stringify(r);
    }""",r)
    page.click("#runLocal")
    page.locator("#saveLocal:enabled").wait_for()
    page.locator("#localOutput summary").first.click()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as dl:
        page.click("#saveLocal")
    local=json.loads(dl.value.path().read_text())
    assert len(local["scenarios"])==256 and len(local["results"])==4
    assert page.evaluate("""r=>{
      const p=r.periodSettings;
      const s=periodStudy(r.sequenceOptions,p.duration,p.windowSize,p.cutoff);
      const g=recoveryStudy(s,r,r.controls);
      let x;
      do{x=g.next()}while(!x.done);
      return JSON.stringify(x.value)===JSON.stringify(r);
    }""",local)
    for row in local["results"]:
        print(row["slots"],row["packs"],row["both"],row["unaffected"],row["recovered"],row["unresolved"],row["recoveredWithMoreMissed"])
    assert "148 of 256 passed both" in page.inner_text("#localOutput")
    assert "158 of 376 redirected pairs" in page.inner_text("#localOutput")
    assert "Projected shortages reduced · 66 scenarios" in page.inner_text("#localOutput")
    trace=page.locator("#localOutput details").filter(has_text="Workload seed 90216").first
    trace.locator("summary").click()
    assert "Hospital 2 · 6 counted" in trace.inner_text()
    assert "Transfer allocation 1 → 0" in trace.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#localGuard","keep")
    assert page.is_disabled("#saveLocal")
    page.click("#runLocal")
    page.locator("#saveLocal:enabled").wait_for()
    assert "0 of 218 redirected pairs" in page.inner_text("#localOutput")
    page.fill("#localTravel","7")
    page.click("#runLocal")
    assert "transfer delay" in page.inner_text("#localOutput")
    page.fill("#localTravel","2")
    page.fill("#localBuffer","2")
    assert page.is_disabled("#saveLocal")
    page.select_option("#localSample","repeat")
    page.click("#runLocal")
    page.locator("#saveLocal:enabled").wait_for()
    assert "142 of 256 passed both" in page.inner_text("#localOutput")
    assert "fewer on-time starts in 10 scenarios" in page.inner_text("#localOutput")
    page.fill("#localLimit","-1")
    page.click("#runLocal")
    assert "redirection limit" in page.inner_text("#localOutput")
    page.fill("#localLimit","12")
    page.fill("#localSites","99")
    assert page.is_disabled("#saveLocal") and page.is_enabled("#saveOutage")
    page.click("#runLocal")
    assert "hospitals" in page.inner_text("#localOutput")
    page.fill("#outDuration","4")
    assert page.is_disabled("#runLocal") and not page.inner_text("#localOutput")
    assert page.is_disabled("#saveOutage") and not output.inner_text()
    page.click("#runOutage")
    assert "period 6" in output.inner_text()
    page.fill("#outDuration","1")
    page.click("#runOutage")
    page.fill("#budgetRequired","95")
    assert not output.inner_text() and page.is_disabled("#saveOutage")
    assert not errors,errors
    browser.close()
    print("Mobile interruption analysis, export replay, invalid inputs and cancellation passed")
