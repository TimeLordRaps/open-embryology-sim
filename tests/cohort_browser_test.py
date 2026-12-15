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
    assert "79.8%" in page.inner_text("#summary") and "62.2%" in page.inner_text("#summary"),errors
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert "73.9%" in page.inner_text("#contrast") and "66.2%" in page.inner_text("#contrast")
    assert "7.13" in page.inner_text("#contrast") and "Persistent" in page.inner_text("#summary")
    assert "Spread 7.86 · correlation 0.741" in page.inner_text("#fits")
    assert "Fitted ·" in page.inner_text("#trace")
    monitor=page.locator("#monitor article").last
    assert monitor.inner_text().count("Flagged")==2 and "61.8%" in monitor.inner_text()
    assert "0 of 16 assessed hospitals flagged" in page.inner_text("#poolCards")
    assert "11 of 16 assessed hospitals flagged" in page.inner_text("#poolCards")
    page.fill("#changedSites","17")
    assert page.is_disabled("#savePool")
    page.click("#run")
    assert page.is_disabled("#savePool") and "hospitals" in page.inner_text("#message")
    page.fill("#changedSites","1")
    page.click("#run")
    assert page.inner_text("#poolCards").count("Pooled · No flag")==2
    assert not page.is_visible("#peerTable")
    page.fill("#seed","103")
    page.click("#run")
    assert "Local only" in page.inner_text("#poolCards")
    assert "Flagged hospitals · 1 ↑" in page.inner_text("#poolCards")
    assert "3.91" in page.inner_text("#peerRows") and "1920 usable histories" in page.inner_text("#peerRows")
    assert "No flag (0.16)" in page.inner_text("#peerRows")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#calibrate")
    page.wait_for_function("!document.querySelector('#saveCalibration').disabled",timeout=30000)
    assert "3.00 → 3.14" in page.inner_text("#thresholdResult")
    assert "Local only → Local only" in page.inner_text("#thresholdResult")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as calibration:
        page.click("#saveCalibration")
    result=json.loads(calibration.value.path().read_text())
    assert len(result["trials"])==199 and result["adjustedCount"]==9
    assert page.evaluate("r=>JSON.stringify(finishCalibration(forecastCohort(r.options),r.trials))===JSON.stringify(r)",result)
    with page.expect_download() as pooled:
        page.click("#savePool")
    packets=json.loads(pooled.value.path().read_text())
    assert len(packets)==16
    for p in packets:
        assert set(p)=={"site","metric","history","current"}
        for period in ("history","current"):
            assert set(p[period])=={"noise","growth"}
            for m in p[period].values():
                assert set(m)=={"count","mean","scatter"} and m["count"]==128
    assert page.evaluate("p=>poolSites(p).growth.currentCount",packets)==2048
    assert page.evaluate("p=>reviewSites(p).review.noise.flags[0].site",packets)==1
    page.click("#calibrate")
    page.fill("#seed","42")
    assert page.is_disabled("#saveCalibration") and not page.text_content("#thresholdResult")
    page.fill("#changedSites","16")
    page.fill("#priorCorrelation","-1.1")
    page.click("#run")
    assert page.is_disabled("#save") and "historical spread" in page.inner_text("#message")
    page.fill("#priorCorrelation","0.7")
    page.fill("#priorSpread","8")
    page.click("#run")
    assert monitor.inner_text().count("No flag")==2 and "79.0%" in monitor.inner_text()
    page.fill("#trainingCount","127")
    page.click("#run")
    assert "training histories" in page.inner_text("#message") and page.is_disabled("#save")
    page.fill("#trainingCount","128")
    page.fill("#actual","10")
    page.click("#run")
    assert "Fit limited" in page.inner_text("#fits")
    page.fill("#forecastCorrelation","1")
    page.click("#run")
    assert "strictly between" in page.inner_text("#message") and page.is_disabled("#save")
    page.fill("#forecastCorrelation","-0.4")
    page.fill("#actual","11")
    assert page.is_disabled("#save") and not page.is_visible("#results")
    page.click("#run")
    assert "spreads" in page.inner_text("#message")
    page.fill("#actual","5")
    page.fill("#persistence","0")
    page.check("#late")
    page.click("#run")
    page.fill("#inspect","16")
    page.press("#inspect","Tab")
    assert "Late" in page.inner_text("#trace") and "case 16 " in page.inner_text("#message")
    assert "week 28" in page.inner_text("#trace") and "(projected)" in page.inner_text("#trace")
    assert "16 unknown" in page.inner_text("#poolCards")
    assert "Unknown" in monitor.inner_text() and "0 usable evaluation histories" in monitor.inner_text()
    with page.expect_download() as dl:
        page.click("#save")
    r=json.loads(dl.value.path().read_text())
    assert r["experiment"]["fit"]["count"]==128 and r["experiment"]["example"]["score"]["estimate"]["fitted"]["inputs"]==[18,24]
    assert r["options"]["forecastCorrelation"]==-0.4
    assert r["experiment"]["example"]["score"]["estimate"]["persistent"]["inputs"]==[18,24]
    assert r["options"]["priorSpread"]==8 and r["options"]["priorCorrelation"]==0.7
    assert r["experiment"]["monitor"]["growth"]["status"]=="Unknown"
    assert r["matched"]==r["experiment"] and r["inspect"]==16
    assert page.evaluate("r=>JSON.stringify(forecastCohort(r.options,r.inspect))===JSON.stringify(r)",r)
    assert not errors,errors
    browser.close()
    print("Mobile cohort navigation, invalidation, late case and export replay passed")
