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
    def export():
        with page.expect_download() as download:
            page.click("#saveBudget")
        r=json.loads(download.value.path().read_text())
        assert page.evaluate("""r=>{
          const trials=demandTrials(r.selected,r.lanes,r.extra,r.burstHour);
          const {ledger}=supplyReplay(r.selected,r.lanes,r.settings);
          const original=fixedSupplyComparison(trials,ledger,r.settings.depot,r.lanes).original;
          return JSON.stringify(compareWaits(r,r.report))===JSON.stringify(r.waits)&&JSON.stringify(original)===JSON.stringify(r.original)&&
            JSON.stringify(allocateOpening(trials,r.lanes,original,r.report.limit,r.report.protect,r.report.guardUnfilled,r.report.guardSites))===JSON.stringify(r.report);
        }""",r)
        print(r["report"]["limit"],r["report"]["best"])
        return r["report"]
    page.fill("#dispatch","8")
    trade=export()
    assert page.inner_text("#waitSummary")=="15 longer · 4 lost starts · 49 shorter · 4 gained starts · 27 same wait · 1 still unfilled"
    assert page.locator("#waitRows tr").first.locator("td").all_text_contents()==["Valley","Case 8","4","0","8","Longer"]
    assert page.locator("#waitRows tr").count()>=4
    page.select_option("#waitFilter","all")
    assert page.locator("#waitRows tr").count()==100
    page.select_option("#waitTrial","2")
    assert page.locator("#waitRows tr").count()==120 and "Burst 20" in page.inner_text("#waitRows")
    page.select_option("#waitFilter","better")
    assert page.locator("#waitRows tr").count()>0
    assert trade["best"]["worst"]==56 and not trade["guardSites"]
    page.locator("#siteComparison summary").nth(1).click()
    assert "0 → 4" in page.inner_text("#siteComparison") and "Increase" in page.inner_text("#siteComparison")
    page.check("#guardSites")
    guarded=export()
    assert page.inner_text("#waitSummary").startswith("0 longer · 0 lost starts")
    assert not page.locator("#waitRows").count()
    print("Guarded minimum",guarded["siteMinimum"])
    assert all(a["missed"]<=b["missed"] and a["unfilled"]<=b["unfilled"] for s in guarded["siteChecks"] for a,b in zip(s["after"],s["before"]))
    assert page.inner_text("#siteWarning").startswith("0 ")
    page.uncheck("#sameBudget")
    page.fill("#openingLimit",str(guarded["siteMinimum"]-1))
    assert export()["plan"] is None and not page.locator("#siteWarning,#waitComparison").count()
    page.fill("#openingLimit",str(guarded["siteMinimum"]))
    assert export()["plan"] is not None
    page.check("#sameBudget")
    page.uncheck("#guardSites")
    page.fill("#dispatch","12")
    base=export()
    assert base["limit"]==15
    assert all(a["unfilled"]<=b["unfilled"] for a,b in zip(base["rows"],base["baseline"]))
    page.uncheck("#guardUnfilled")
    assert export()["best"]["unfilled"]==28
    page.check("#guardUnfilled")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#tryAllocation")
    assert export()["best"]["scheduled"]==0
    page.uncheck("#sameBudget")
    page.fill("#openingLimit","0")
    assert export()["plan"] is None
    page.uncheck("#keepBaseline")
    page.uncheck("#guardUnfilled")
    assert export()["best"]["counts"]==[0,0,0]
    page.fill("#openingLimit","")
    assert page.is_disabled("#saveBudget") and not page.is_disabled("#saveDemand")
    page.fill("#openingLimit","3000")
    assert export()["best"]["worst"]==0
    page.fill("#burstHour","")
    assert page.is_hidden("#stockBudget") and page.is_disabled("#saveBudget")
    page.fill("#burstHour","0")
    page.fill("#extraRequests","500")
    page.click("#large")
    page.fill("#openingLimit","1200")
    assert export()["eligible"]>0
    page.fill("#budget","0")
    assert page.is_hidden("#stockBudget")
    assert not errors,errors
    browser.close()
