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
    page.click("#runReview")
    assert "486 added reviews" in page.inner_text("#reviewOutput"),errors
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert "Review removed · 381" in page.inner_text("#pairedSummary")
    assert "Withheld reading · 284.30" in page.inner_text("#pairDetail")
    assert page.input_value("#pairCase")=="90"
    page.click('[data-pair="gained"]')
    assert "No review" in page.locator("#pairDetail article").first.inner_text()
    assert "No review" not in page.locator("#pairDetail article").last.inner_text()
    page.fill("#pairCase","129")
    assert "existing period" in page.inner_text("#pairDetail")
    page.fill("#pairCase","1")
    assert page.locator("#pairDetail article").count()==2
    page.set_viewport_size({"width":1366,"height":900})
    assert page.evaluate("document.documentElement.scrollWidth<=1366")
    page.set_viewport_size({"width":390,"height":844})
    with page.expect_download() as dl:
        page.click("#saveReview")
    work=json.loads(dl.value.path().read_text())
    assert page.evaluate("""r=>{
      const s=periodStudy(r.options,r.duration,r.windowSize,r.cutoff);
      return JSON.stringify(forecastWorkload(s,r.settings,r.threshold))===JSON.stringify(r);
    }""",work)
    page.click("#runMix")
    assert "2899 of 12288 reports late" in page.inner_text("#mixOutput")
    assert "460 of 460" in page.inner_text("#mixOutput")
    assert "366 of 460" in page.inner_text("#mixOutput")
    page.click("#repeatMix")
    page.locator("#saveMixRepeat:enabled").wait_for(timeout=30000)
    assert "More misses · 11" in page.locator("#mixRepeatOutput article").last.inner_text()
    with page.expect_download() as dl:
        page.click("#saveMixRepeat")
    repeats=json.loads(dl.value.path().read_text())
    assert len(repeats["rows"])==16
    assert repeats["controls"]["blend"]=={"weight":50,"minimum":20}
    page.click("#runTrade")
    page.click("#stopTrade")
    assert page.is_disabled("#saveTrade") and "Stopped" in page.inner_text("#tradeStatus")
    page.click("#runTrade")
    page.locator("#saveTrade:enabled").wait_for(timeout=60000)
    assert page.locator("#tradeMap button").count()==36
    assert "Weight 50% · minimum 20%" in page.inner_text("#tradeDetail")
    page.click('#tradeMap button[data-cell="8"]')
    assert "Weight 5% · minimum 20%" in page.inner_text("#tradeDetail")
    assert "+0.44" in page.inner_text("#tradeDetail") and "-0.19" in page.inner_text("#tradeDetail")
    page.select_option("#tradeSample","repeat")
    assert page.inner_text('#tradeMap button[aria-pressed="true"]')=="-0.19"
    page.select_option("#tradeMetric","lateShare")
    assert page.inner_text('#tradeMap button[aria-pressed="true"]')=="27.7%"
    with page.expect_download() as dl:
        page.click("#saveTrade")
    grid=json.loads(dl.value.path().read_text())
    assert grid["cells"][8]["initial"]["missed"]==.4375
    assert grid["cells"][8]["repeat"]["missed"]==-.1875
    assert [c["cohortSeed"] for c in grid["cohorts"][:16]]==[x["cohortSeed"] for x in repeats["rows"]]
    page.click("#mixOutput summary")
    assert page.locator("#mixOutput tbody tr").count()==16
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#repeatMix")
    page.fill("#mixMinimum","51")
    assert page.is_disabled("#saveTrade") and page.is_hidden("#tradePanel")
    assert page.is_disabled("#saveMixRepeat") and not page.inner_text("#mixRepeatOutput")
    page.click("#runMix")
    assert "minimum share" in page.inner_text("#mixOutput")
    page.fill("#mixMinimum","20")
    page.select_option("#mixScope","local")
    assert page.is_disabled("#saveMix") and page.is_enabled("#saveReview")
    page.click("#runMix")
    assert "164 of 460" in page.inner_text("#mixOutput")
    with page.expect_download() as dl:
        page.click("#saveMix")
    mix=json.loads(dl.value.path().read_text())
    assert page.evaluate("""r=>{
      const s=periodStudy(r.options,r.duration,r.windowSize,r.cutoff);
      return JSON.stringify(mixedReviewStudy(s,r.settings,r.threshold,r.controls))===JSON.stringify(r);
    }""",mix)
    page.fill("#delayedSlots","2")
    assert page.is_disabled("#saveMix") and page.is_disabled("#runTrade")
    page.click("#runMix")
    card=page.locator("#mixOutput article").first
    assert "542 slots and 460 packs" in card.inner_text()
    assert "Missed · 173" in card.inner_text() and "Ordinary · 0" in card.inner_text()
    page.select_option("#mixDispatch","projected")
    assert page.is_disabled("#saveMix")
    page.click("#runMix")
    assert "Missed · 173 → 174" in card.inner_text()
    page.click("#repeatMix")
    page.locator("#saveMixRepeat:enabled").wait_for(timeout=30000)
    assert "Projected dispatch versus request counts" in page.inner_text("#mixRepeatOutput")
    assert "Fewer misses · 6" in page.locator("#mixRepeatOutput article").nth(4).inner_text()
    with page.expect_download() as dl:
        page.click("#saveMix")
    paired=json.loads(dl.value.path().read_text())
    assert paired["policies"]["ratio"]["countDispatch"]["totals"]["missed"]==173
    assert paired["policies"]["ratio"]["resources"]["totals"]["missed"]==174
    page.select_option("#mixScope","network")
    page.select_option("#mixDispatch","bands")
    assert page.is_enabled("#mixPercentile")
    page.fill("#mixPercentile","91")
    page.click("#runMix")
    assert "percentile" in page.inner_text("#mixOutput")
    page.fill("#mixPercentile","80")
    page.click("#runMix")
    assert "38 of 64 inside range" in card.inner_text()
    assert "16 past changes" in page.inner_text("#arrivalTrace")
    page.select_option("#arrivalSite","2")
    page.select_option("#arrivalRule","protected")
    assert "64 past changes" in page.inner_text("#arrivalTrace")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#repeatMix")
    page.locator("#saveMixRepeat:enabled").wait_for(timeout=30000)
    assert "Lower slot loss · 15 of 16" in page.locator("#mixRepeatOutput article").nth(9).inner_text()
    page.click("#fitArrivals")
    page.click("#cancelArrivals")
    assert page.is_disabled("#saveArrivals") and "Stopped" in page.inner_text("#arrivalStatus")
    page.click("#fitArrivals")
    page.locator("#saveArrivals:enabled").wait_for(timeout=40000)
    assert "568 → 817" in page.inner_text("#arrivalResults")
    page.select_option("#arrivalRule","ratio")
    assert "572 → 816" in page.inner_text("#arrivalResults")
    assert "30.81 → 23.64" in page.inner_text("#arrivalResults")
    assert "Hospital 2 and the whole network" in page.inner_text("#stressResults")
    assert "832 of 1024 inside" in page.inner_text("#stressResults")
    assert "47 of 64 inside" in page.inner_text("#stressResults")
    page.select_option("#arrivalSite","1")
    assert "Hospital 1 and the whole network" in page.inner_text("#stressResults")
    assert "62 of 64 inside" in page.inner_text("#stressResults")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as dl:
        page.click("#saveArrivals")
    calibration=json.loads(dl.value.path().read_text())
    assert len(calibration["tests"])==16 and len(calibration["fitSeeds"])==16
    assert calibration["summary"]["ratio"]["slots"]["adjusted"]["inside"]==816
    assert calibration["comparisons"]["shifted"]["ratio"]["local"][2]["missed"]==934
    assert calibration["stress"]["feedbackWindow"]==2
    assert calibration["comparisons"]["shifted"]["ratio"]["adaptive"][2]["slots"]["available"]==48
    assert "Hospital with feedback" in page.inner_text("#stressResults")
    page.select_option("#feedbackWindow","1")
    assert page.is_disabled("#saveArrivals") and not page.inner_text("#stressResults")
    page.fill("#stressFirst","17")
    assert page.is_disabled("#saveArrivals") and not page.inner_text("#stressResults")
    page.click("#fitArrivals")
    assert "test hospital" in page.inner_text("#arrivalStatus")
    page.fill("#stressFirst","2")
    page.fill("#resLag","3")
    assert page.is_disabled("#saveArrivals")
    assert page.is_hidden("#arrivalPanel")
    page.click("#runMix")
    assert "No eligible forecasts" in card.inner_text()
    page.click("#fitArrivals")
    assert "No eligible forecasts" in page.inner_text("#arrivalStatus")
    assert page.is_disabled("#saveArrivals")
    page.fill("#resLag","1")
    page.select_option("#mixDispatch","count")
    page.select_option("#reviewOrder","reviews")
    page.click("#runMix")
    assert "Missed · 204" in card.inner_text() and "Ordinary · 201" in card.inner_text()
    page.fill("#timelyPacks","0")
    page.click("#runMix")
    assert "requirements" in page.inner_text("#mixOutput")
    page.fill("#timelyPacks","1")
    page.fill("#mixFirst","101")
    page.click("#runMix")
    assert "percentages" in page.inner_text("#mixOutput") and page.is_disabled("#saveMix")
    page.fill("#mixFirst","80")
    page.click("#runMix")
    page.fill("#reviewThreshold","-1")
    assert page.is_disabled("#saveMix") and not page.inner_text("#mixOutput")
    assert page.is_disabled("#saveReview") and page.is_hidden("#pairedPanel")
    page.click("#runReview")
    assert "threshold" in page.inner_text("#reviewOutput")
    page.fill("#reviewThreshold","1")
    page.click("#runReview")
    page.fill("#changedSites","1")
    assert page.is_disabled("#saveReview") and not page.inner_text("#reviewOutput")
    page.click("#run")
    page.click("#runResources")
    assert page.locator("#resourceResult tbody tr").count()==8,errors
    assert "1184 requests" in page.inner_text("#resourceResult")
    assert page.locator("#resourceTrace tbody tr").count()==6
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert page.input_value("#resMethod")=="hybrid"
    assert "Lowest hospital on-time rate" in page.inner_text("#resourceResult")
    assert "%" in page.inner_text("#resourceTrace")
    assert page.locator("#accessBars > div").count()==16
    page.fill("#resTarget","101")
    page.click("#runResources")
    assert "whole access target" in page.inner_text("#resourceResult")
    page.fill("#resTarget","100")
    page.fill("#resSlots","0")
    page.click("#runResources")
    assert "Minimum shortfall · 32" in page.inner_text("#accessBound")
    page.select_option("#resMethod","target")
    assert "Reserved pairs" in page.inner_text("#resourceTrace")
    page.fill("#resTarget","60")
    page.fill("#resSlots","12")
    page.fill("#resVariation","9")
    page.click("#runResources")
    assert "Variation cannot exceed" in page.inner_text("#resourceResult")
    page.fill("#resVariation","6")
    page.fill("#resDemandSeed","1234")
    page.fill("#resSites","3")
    page.fill("#resQueueShare","25")
    page.fill("#resFirst","2")
    assert page.is_disabled("#saveResources") and not page.is_visible("#resourceDetail")
    page.fill("#resLag","0")
    page.click("#runResources")
    assert "whole resource counts" in page.inner_text("#resourceResult")
    page.fill("#resLag","2")
    page.click("#runResources")
    page.select_option("#resMethod","queue")
    assert page.input_value("#resHospital")=="2"
    with page.expect_download() as dl:
        page.click("#saveResources")
    r=json.loads(dl.value.path().read_text())
    assert r["settings"]["target"]==60 and "shortfall" in r["methods"]["target"]
    assert r["settings"]["demandSeed"]==1234 and r["settings"]["queueShare"]==25
    assert r["settings"]["variation"]==6 and len(r["methods"]["hybrid"]["access"])==16
    assert r["settings"]["first"]==2 and r["settings"]["lag"]==2
    assert page.evaluate("""r=>{
      const p=r.periodSettings;
      const s=periodStudy(r.sequenceOptions,p.duration,p.windowSize,p.cutoff);
      return JSON.stringify(resourceStudy(s,r.settings))===JSON.stringify(r);
    }""",r)
    page.fill("#adaptiveCutoff","4")
    assert page.is_disabled("#saveResources") and not page.inner_text("#resourceResult")
    assert not errors,errors
    browser.close()
    print("Mobile resource comparison, lag validation, hospital selection, export replay and invalidation passed")
