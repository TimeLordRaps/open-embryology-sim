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
    page.fill("#elapsed","17")
    rows=page.locator("#bloodReviewRows tr")
    assert "Hour 37 · Reporting" in rows.first.inner_text()
    assert "grams per litre" not in page.inner_text("#bloodReviewRows")
    page.fill("#elapsed","18")
    assert "118 grams per litre" in rows.first.inner_text()
    assert "Hour 54" in rows.nth(6).inner_text() and "118" not in rows.nth(6).inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill("#deliveryRound","5")
    assert "Unfilled" in rows.first.locator("td").last.inner_text()
    page.fill("#deliveryRound","2")
    for key,bad,good in [("rounds","0","4"),("extraRequests","501","20"),("dispatchGap","0","8")]:
        page.fill("#"+key,bad)
        assert not rows.count() and page.is_disabled("#saveProjection")
        page.fill("#"+key,good)
        assert rows.count() and not page.is_disabled("#saveProjection")
    page.fill("#extraRequests","0")
    assert rows.count()==2
    page.fill("#extraRequests","20")
    page.fill("#elapsed","35")
    assert "118 grams per litre" in rows.nth(6).inner_text()
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
      const {selected}=surgePlan(r.input,access),{lanes}=r.input;
      const {settings,reviews}=r;
      const {ledger}=supplyReplay(selected,lanes,settings);
      const {extra,burstHour,percent,lag,options}=reviews;
      const ctx={selected,lanes,settings,ledger,extra,burstHour};
      const replay=surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice);
      return JSON.stringify(bloodReviews(replay,ctx,replenish(ctx,percent,lag,options)))===JSON.stringify(reviews);
    }""",record)
    assert not errors,errors
    browser.close()
    print("Individual replenishment mobile, cutoffs, controls, invalidation and replay passed")
