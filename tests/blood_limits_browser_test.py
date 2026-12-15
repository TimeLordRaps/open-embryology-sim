import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.fill("#elapsed","18")
    rows=page.locator("#bloodLimitRows tr")
    assert rows.count()==16,(errors,page.inner_text("#projectionResult"))
    assert rows.first.inner_text().count("118 grams per litre")==2
    page.fill("#spaceRidge","5")
    assert rows.first.inner_text().count("118 grams per litre")==1 and "Unfilled" in rows.first.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>{
      const out=surgePlan(r.input,access),{lanes}=r.input;
      const {settings,reviews,limits}=r;
      const {ledger}=supplyReplay(out.selected,lanes,settings);
      const {extra,burstHour,percent,lag,options}=reviews;
      const ctx={selected:out.selected,lanes,settings,ledger,extra,burstHour};
      const replay=surgeProjection(r.input,out,r.replay.choice);
      const report=replenish(ctx,percent,lag,options);
      const comparison=compareExpiration(ctx,report,limits.life);
      const storage=storageReplay(ctx,comparison,limits.caps);
      return JSON.stringify(bloodLimits(replay,bloodReviews(replay,ctx,report),comparison,storage))===JSON.stringify(limits);
    }""",record)
    page.fill("#spaceRidge","4")
    assert not rows.count() and "unavailable" in page.inner_text("#bloodLimitResult")
    page.fill("#spaceRidge","30")
    page.fill("#freshLife","1")
    assert rows.first.inner_text().count("Unfilled")==2
    page.fill("#freshLife","0")
    assert not rows.count()
    page.fill("#freshLife","24")
    page.fill("#extraRequests","0")
    assert rows.count()==4
    assert not errors,errors
    browser.close()
    print("Constrained comparison, invalidation, mobile layout and exported replay passed")
