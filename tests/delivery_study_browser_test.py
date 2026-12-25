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
    page.click("#stockHistory summary")
    page.check("#varyDemand")
    page.click("#studyRun")
    rows=page.locator("#studyRows tr")
    assert rows.last.locator("td").all_text_contents()==["19","92","127","0 → 128","71 → 128"],errors
    split=page.locator("#allocationRows tr")
    assert split.last.locator("td").all_text_contents()==["19","7","7","57 → 33","126","128 → 125","128 → 126"]
    assert "Harbor 0 · Valley 1 · Ridge 2" in page.inner_text("#studyResult")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    local=page.locator("#localCoverageRows tr")
    assert local.last.locator("td").all_text_contents()==["Network","122","33 → 35","126 → 128","125 → 127"]
    assert local.nth(5).locator("td").last.inner_text()=="127 → 127"
    access=page.locator("#partialAccessRows tr")
    assert access.count()==6
    assert "5170 / 8704" in access.nth(4).inner_text()
    assert "2 gained · 0 lost" in access.nth(4).inner_text()
    assert "0 gained · 55 lost" in access.last.inner_text()
    adaptive=page.locator("#redirectRows tr")
    assert adaptive.last.locator("td").all_text_contents()==["2 of 512","8704 → 8704","2559 → 2560","2686 → 2687","3 → 1","0 → 0","125 → 127","126 → 127"]
    assert page.locator("#redirectTrace tbody tr").count()==12
    assert "changed" in page.locator("#redirectTrial option:checked").inner_text()
    page.select_option("#redirectTrial","0")
    assert "19 → 19" in page.inner_text("#redirectTrace")
    page.select_option("#redirectPolicy","independent")
    assert "21 → 20" in page.inner_text("#redirectTrace")
    cap=page.locator("#capRows tr")
    assert cap.last.locator("td").all_text_contents()==["33","0","2","1","126","125","126"]
    page.fill("#studyCap","-1")
    assert not cap.count() and not access.count() and not adaptive.count()
    page.click("#studyRun")
    assert "combined delivery limit" in page.inner_text("#studyResult")
    page.fill("#studyCap","36")
    page.click("#studyRun")
    assert cap.last.locator("td").all_text_contents()==["35","1","0","0","128","127","128"]
    page.fill("#floorHarbor","129")
    assert not local.count()
    page.click("#studyRun")
    assert "whole coverage targets" in page.inner_text("#studyResult")
    page.fill("#floorHarbor","0")
    page.click("#studyRun")
    assert local.last.locator("td").nth(2).inner_text()=="33 → 34"
    def export():
        with page.expect_download() as download:
            page.click("#saveProjection")
        return json.loads(download.value.path().read_text())
    r=export()
    assert r["study"]["cap"]==36
    assert r["study"]["floors"]=={"Harbor":0,"Valley":128,"Ridge":128}
    assert page.evaluate("""r=>{
       const out=surgePlan(r.input,access);
       const replay=surgeProjection(r.input,out,r.replay.choice);
       return JSON.stringify(deliveryStudy(replay,out,r.stock.settings,r.ensemble.options,r.study.target,r.study.floors,r.study.cap,r.study.forecastChance,r.study.prior))===JSON.stringify(r.study);
    }""",r)
    page.fill("#studyTarget","0")
    assert not split.count() and not rows.count() and export()["study"] is None
    page.click("#studyRun")
    assert "128 histories" in page.inner_text("#studyResult")
    page.fill("#studyTarget","128")
    page.click("#studyRun")
    assert rows.last.locator("td").nth(2).inner_text()=="128"
    page.fill("#visitLife","660")
    page.click("#studyRun")
    assert page.locator("#expirationTrace tbody tr").count()==12
    assert "expiration differs" in page.locator("#redirectTrial option:checked").inner_text()
    assert "7622 → 7666" in page.locator("#expirationDispatchRows tr").last.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    projected=page.locator("#forecastDispatchRows tr").last
    assert "7666 → 7552" in projected.inner_text()
    assert page.locator("#forecastTrace tbody tr").count()==12
    learned=page.locator("#learningRows tr").last
    assert "7552 → 7580" in learned.inner_text()
    assert "781 → 793" in page.inner_text("#learningError")
    assert page.locator("#learningTrace tbody tr").count()==12
    assert "0 / 0" in page.locator("#learningTrace tbody tr").first.inner_text()
    page.fill("#priorWeight","129")
    assert not learned.count()
    page.click("#studyRun")
    assert "starting weight" in page.inner_text("#studyResult")
    page.fill("#priorWeight","0")
    page.click("#studyRun")
    assert export()["study"]["prior"]==0
    page.fill("#priorWeight","4")
    page.fill("#forecastChance","101")
    assert not projected.count()
    page.click("#studyRun")
    assert "forecast chance" in page.inner_text("#studyResult")
    page.fill("#forecastChance","0")
    page.click("#studyRun")
    assert "7666 → 7666" in projected.inner_text()
    assert "7666 → 7614" in learned.inner_text()
    assert export()["study"]["forecastChance"]==0
    page.fill("#visitLife","1")
    assert not rows.count()
    page.click("#studyRun")
    assert "No fit" in rows.last.inner_text() and "No fit" in split.last.inner_text()
    assert "No fit" in local.last.inner_text()
    assert "Unattainable" in cap.last.inner_text()
    page.uncheck("#varyDemand")
    assert not split.count() and not rows.count() and export()["study"] is None
    assert not errors,errors
    browser.close()
    print("Mobile delivery comparison, invalidation, infeasibility and exported replay passed")
