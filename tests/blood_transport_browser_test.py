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
    page.fill("#elapsed","15")
    rows=page.locator("#bloodTransportRows tr")
    assert rows.count()==8,(errors,page.inner_text("#bloodTransportResult"))
    assert rows.first.inner_text().count("118 grams per litre")==4
    page.select_option("#tripSite","Ridge")
    page.select_option("#tripHour","12")
    assert rows.first.inner_text().count("118 grams per litre")==1
    assert "Hour 46" in rows.first.inner_text()
    page.fill("#elapsed","27")
    assert rows.first.inner_text().count("118 grams per litre")==4
    page.check("#enableCorrection")
    page.uncheck("#exactNotice")
    page.fill("#reportedDelay","12")
    page.fill("#receiptLag","4")
    assert rows.first.locator("td").count()==5
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert record["transport"]["receiptLag"]==4 and record["transport"]["reportedDelay"]==12
    assert page.evaluate("""r=>{
      const out=surgePlan(r.input,access),{lanes}=r.input;
      const {settings,reviews,limits,transport:t}=r;
      const {ledger}=supplyReplay(out.selected,lanes,settings);
      const {extra,burstHour,percent,lag,options}=reviews;
      const ctx={selected:out.selected,lanes,settings,ledger,extra,burstHour};
      const replay=surgeProjection(r.input,out,r.replay.choice);
      const report=replenish(ctx,percent,lag,options);
      const comparison=compareExpiration(ctx,report,limits.life);
      const storage=storageReplay(ctx,comparison,limits.caps);
      const {forecast}=receivingComparison(ctx,report,limits.life,storage);
      const shock=travelShock(ctx,forecast,limits.caps,t.destination,t.departure,t.delay);
      const run=(f=null,l=null)=>recoverRoute(ctx,forecast,limits.caps,shock,t.noticeLag,true,t.reportedDelay,f,l);
      const data={forecast,shock,service:run(),revised:run(t.followUp),confirmed:run(t.followUp,t.receiptLag)};
      return JSON.stringify(bloodTransport(replay,bloodReviews(replay,ctx,report),data))===JSON.stringify(t);
    }""",record)
    for field,bad,good in [("receiptLag","169","0"),("tripDelay","49","16"),("spaceRidge","4","30")]:
        page.fill("#"+field,bad)
        assert not rows.count()
        page.fill("#"+field,good)
        assert rows.count()==8
    page.fill("#position","1")
    assert "Blood count at Harbor" in page.inner_text("#bloodTransportResult")
    assert not errors,errors
    browser.close()
    print("Individual transport controls, release timing, mobile width, export and invalidation passed")
