import os
from statistics import NormalDist
from pathlib import Path
import json
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    page.select_option("#person","1")
    page.select_option("#visit","1")
    page.select_option("#spacing","4")
    for key,value in [("headAbdomen","0.8"),("headFemur","0.6"),("residual","0.5"),("startSpread","3"),("rho","0.5"),("actualPersistence","-0.8")]:
        page.fill("#"+key,value)
    # Trigger cancellation before the asynchronous batches can finish on a fast run.
    page.evaluate("""() => {
        document.querySelector('#runModels').click();
        const stop=document.querySelector('#stopModels');
        if(stop.disabled) throw Error('Cancellation was unavailable');
        stop.click();
    }""")
    assert page.is_disabled("#saveModels")
    page.click("#runModels")
    page.wait_for_selector("#modelBody:visible")
    assert "6.13" in page.inner_text("#modelResult")
    assert "Week 34 · 500 slots" in page.inner_text("#capacityResult")
    assert "3.764" in page.inner_text("#capacityResult")
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    def conditional_export():
        with page.expect_download() as dl:
            page.click("#individualSave")
        return json.loads(dl.value.path().read_text())
    assert page.locator("#individualPlot svg circle").count()==1
    assert "3 readings included" in page.inner_text("#individualPlot")
    assert page.is_disabled('[aria-label="Femur week 26"]')
    page.select_option("#individualThrough","26")
    page.uncheck('[aria-label="Abdomen week 22"]')
    page.uncheck('[aria-label="Femur week 26"]')
    assert page.locator("#individualLedger tbody tr").count()==4
    partial_growth=conditional_export()
    assert [(r["week"],r["metric"]) for r in partial_growth["updates"]]==[(22,0),(22,2),(26,0),(26,1)]
    assert len(partial_growth["paths"])==2000 and len(partial_growth["paths"][0])==6
    assert "truth" not in partial_growth
    assert partial_growth["readingNoise"]==[3,3,3]
    for i,value in enumerate(["10","5","0.5"]):
        page.fill("#precision"+str(i),value)
    edited=conditional_export()
    assert edited["readingNoise"]==[10,5,.5]
    assert edited["sharedUpdated"]==partial_growth["updated"]
    assert [r["value"] for r in edited["updates"]]==[r["value"] for r in partial_growth["updates"]]
    assert [r["deviation"] for r in edited["updates"]]==[10,.5,10,5]
    assert edited["updates"][0]["weight"]<partial_growth["updates"][0]["weight"]
    assert edited["paths"]!=partial_growth["paths"]
    def check_comparison(key,m):
        for i,source in enumerate([partial_growth,edited]):
            row=source["updated"][-1][key][m]
            cells=page.locator("#precisionComparison tbody tr").nth(i).locator("td").all_inner_texts()
            assert cells[1:]==[format(x,".2f") for x in [row["mean"],row["high"]-row["low"]]]
    check_comparison("sizes",0)
    print("Mixed uncertainty",edited["updated"][-1]["sizes"][0])
    page.select_option("#individualKind",index=1)
    page.select_option("#individualMetric",index=2)
    check_comparison("rates",2)
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#biasShare","80")
    persistent=conditional_export()
    assert persistent["biasShare"]==.8
    assert persistent["independentUpdated"]==edited["updated"]
    assert persistent["updated"]!=edited["updated"]
    assert [r["value"] for r in persistent["updates"]]==[r["value"] for r in edited["updates"]]
    assert page.locator("#precisionComparison tbody tr").count()==3
    assert "femur length" in page.inner_text("#offsetEstimate")
    page.select_option("#individualMetric",index=0)
    page.select_option("#individualKind",index=0)
    for i,source in enumerate([partial_growth,persistent,edited]):
        row=source["updated"][-1]["sizes"][0]
        cells=page.locator("#precisionComparison tbody tr").nth(i).locator("td").all_inner_texts()
        assert cells[1:]==[format(x,".2f") for x in [row["mean"],row["high"]-row["low"]]]
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    print("Persistent",persistent["updated"][-1]["sizes"][0],persistent["offsets"][0])
    page.select_option("#individualThrough","18")
    empty=conditional_export()
    assert empty["updated"]==empty["prior"] and all(o["mean"]==0 for o in empty["offsets"])
    page.select_option("#individualThrough","26")
    assert conditional_export()==persistent
    page.fill("#generatedShare","80")
    simulated=conditional_export()
    assert simulated["generatedShare"]==simulated["biasShare"]==.8
    assert simulated["adaptive"]["candidates"]==[-.8,0,.8]
    def check_bounds(key,m):
        for i,name in enumerate(["equal","adaptive","discounted"],1):
            row=simulated["adaptive"][name]["intervals"][key][m]
            assert page.locator("#adaptiveBands tbody tr").nth(i).locator("td").all_inner_texts()[1:]==[format(row[k],".2f") for k in ["low","high"]]
    check_bounds("sizes",0)
    assert page.locator("#adaptiveWeights tbody td:nth-child(2)").all_inner_texts()==[format(100*x,".2f")+"%" for x in simulated["adaptive"]["weights"]]
    assert format(simulated["adaptive"]["adaptive"]["sizes"][0],".2f") in page.inner_text("#adaptiveEstimate")
    assert simulated["study"]["count"]==2000
    assert simulated["updates"][0]["value"]!=persistent["updates"][0]["value"]
    assert "truth" not in simulated and "samples" not in simulated["study"]
    page.select_option("#individualThrough","34")
    later_history=conditional_export()
    page.click("#testChanges")
    page.wait_for_selector("#detectionResults",timeout=30000)
    with page.expect_download() as download:
        page.click("#growthReport")
    assert download.value.suggested_filename=="growth-detection.json"
    detection=json.loads(download.value.path().read_text())
    assert detection["visits"]==[30,34] and detection["after"]==26
    assert "16.67%" in page.inner_text("#changeBaseline") and "33.33%" in page.inner_text("#changeBaseline")
    assert len(detection["batches"])==10 and len(detection["summary"])==2
    for i,group in enumerate(detection["summary"]):
        assert group["count"]==10000
        for j,row in enumerate(group["counts"]):
            cells=page.locator(".detectionCounts").nth(i).locator("tbody tr").nth(j).locator("td").all_inner_texts()
            assert cells==[format(x,".2%") for x in [row["threshold"],row["detectionRate"],row["misses"]/10000,row["falseAlarmRate"]]]
        assert len(group["matched"])==4
        for j,comparison in enumerate(group["matched"]):
            weight=comparison["weight"]
            factor=comparison["logBayesFactor"]
            cells=page.locator(".matchedRates").nth(i).locator("tbody tr").nth(j).locator("td").all_inner_texts()
            assert cells[:3]==[format(x,".2%") for x in [comparison["target"],weight["detectionRate"],factor["detectionRate"]]]
            assert abs(float(cells[-1])-100*(factor["detectionRate"]-weight["detectionRate"]))<.00501
            for k,method in enumerate([weight,factor]):
                assert [b["testIndex"] for b in method["heldOut"]]==[1,2,3,4,5]
                shown=page.locator(".heldOutRates").nth(i).locator("tbody tr").nth(2*j+k).locator("td").all_inner_texts()
                assert shown[2:]==[format(method[x],".2%") for x in ["heldOutFalseAlarmRate","heldOutDetectionRate"]]
        for j,row in enumerate(group["evidenceCounts"]):
            cells=page.locator(".evidenceCounts").nth(i).locator("tbody tr").nth(j).locator("td").all_inner_texts()
            assert cells[0]==str(row["threshold"])+chr(215)
            assert cells[1:]==[format(x,".2%") for x in [row["detectionRate"],row["misses"]/10000,row["falseAlarmRate"]]]
    page.locator("#detectionResults summary").first.click()
    assert page.locator("#detectionResults details").first.locator("tbody tr").count()==8
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert len(later_history["change"]["models"])==21
    assert page.locator("#changeTiming tbody td:last-child").all_inner_texts()==[format(100*r["weight"],".2f")+"%" for r in later_history["change"]["timing"]]
    assert format(later_history["change"]["sizes"][0],".2f") in page.inner_text("#changeEstimate")
    for i,row in enumerate(later_history["change"]["visits"]):
        expected="Unavailable" if not row["eligible"] else format(np.exp(row["logBayesFactor"]),".3f")+chr(215)
        assert page.locator("#visitEvidence tbody tr").nth(i).locator("td").last.inner_text()==expected
    page.click("#compareSchedules")
    page.wait_for_selector("#scheduleResults",timeout=120000)
    with page.expect_download() as download:
        page.click("#growthReport")
    assert download.value.suggested_filename=="growth-schedules.json"
    access=json.loads(download.value.path().read_text())
    schedules=access["schedules"]
    assert len(schedules)==9
    assert schedules[1]["byMetric"]==schedules[2]["byMetric"]
    assert schedules[1]["visits"]==[22,26,30] and schedules[2]["visits"]==[22,26,34]
    for i,group in enumerate(detection["summary"]):
        assert schedules[0]["results"][i]["matched"]==group["matched"]
    for method,target in [("logBayesFactor",.05),("weight",.025)]:
        page.select_option("#scheduleDetector",method)
        page.select_option("#scheduleTarget",str(target))
        for direction in range(2):
            cells=page.locator("#scheduleRates table").nth(direction).locator("tbody tr").evaluate_all("rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))")
            for item,row in zip(schedules,cells,strict=True):
                score=next(v[method] for v in item["results"][direction]["matched"] if v["target"]==target)
                assert row[:3]==[item["label"],str(len(item["visits"]))+" / "+str(item["readings"]),"0.00%"]
                assert row[3:]==[format(score[k],".2%") for k in ["heldOutDetectionRate","heldOutFalseAlarmRate"]]
    assert access["boundaries"]==[26,30,34]
    page.select_option("#scheduleBoundary","30")
    for direction in range(2):
        cells=page.locator("#scheduleRates table").nth(direction).locator("tbody tr").evaluate_all("rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))")
        for item,row in zip(schedules,cells,strict=True):
            scenario=item["results"][direction]["byBoundary"][1]
            if 34 not in item["visits"]:
                assert scenario["scores"] is None and row[2:]==["No follow-up"]
            else:
                score=next(v["weight"] for v in scenario["scores"] if v["target"]==.025)
                assert row[2:]==[format(score[k],".2%") for k in ["early","detected","falseAlarm"]]
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#scheduleBoundary","34")
    assert page.locator("#scheduleRates").inner_text().count("No follow-up")==18
    page.select_option("#scheduleBoundary","unknown")
    sliders=page.locator("#dateMix input[type=range]:not(#dateShift)")
    assert sliders.count()==3
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert page.locator("#scheduleRates tbody tr").nth(1).locator("td").nth(1).inner_text()=="66.67%"
    page.select_option("#visitCap","3")
    assert schedules[1]["readings"]==schedules[2]["readings"]==7
    page.select_option("#readingCap","2")
    assert page.is_visible("#noBudgetFit")
    page.select_option("#readingCap","6")
    assert page.locator(".budgetRates").first.locator("tbody tr td:first-child").all_text_contents()==["Abdomen only","Femur only"]
    page.fill('[data-charge="abdomen"]',"5")
    page.fill('[data-charge="budget"]',"14")
    assert "Short by 1 unit." in page.inner_text("#noBudgetFit")
    page.fill('[data-charge="budget"]',"15")
    assert page.locator(".budgetRates").first.locator("tbody tr td:first-child").all_text_contents()==["Femur only"]
    assert page.locator(".budgetRates").first.locator("tbody tr td:last-child").inner_text()=="0.00"
    page.fill('[data-charge="budget"]',"")
    assert page.is_disabled("#growthReport") and page.locator(".budgetRates").count()==0
    page.fill('[data-charge="budget"]',"27")
    page.select_option("#readingCap","7")
    page.locator("#dateShift").press("End")
    assert page.locator("#shiftValue").inner_text()=="100%"
    assert page.locator(".budgetRates tbody tr").count()==8
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill('[data-calendar="intake"]',"13")
    with page.expect_popup() as popup:
        page.click("#openWeeklySupply")
    supply=popup.value
    supply.wait_for_selector("#weeklyTotals")
    assert supply.url.endswith("index.html?intake=13&weeks=8&offset=20#readiness"),supply.url
    assert "104 histories" in supply.inner_text("#weeklySupply")
    assert supply.input_value('[data-pack="intake"]')=="13"
    supply.close()
    page.fill('[data-calendar="intake"]',"10")
    page.fill('[data-calendar="slots"]',"15")
    assert page.locator("#sitePlans tbody tr").first.locator("td").all_text_contents()==["Follow-up 30","40","0","0","7"]
    page.select_option("#sitePlan","Follow-up 34")
    assert page.locator("#siteDemand tbody tr").last.locator("td").all_text_contents()==["23","10","30","0","0"]
    page.fill('[data-calendar="closure"]',"23")
    page.fill('[data-calendar="delay"]',"0")
    assert page.locator("#queuePlans tbody tr").nth(1).locator("td").all_text_contents()==["Follow-up 34","210","0","30","0"]
    access_rows=page.locator("#siteAccess tbody tr")
    assert access_rows.nth(1).locator("td").all_text_contents()==["30","80","70","10","4.00"]
    assert access_rows.last.locator("td").all_text_contents()==["34","0","0","80","—"]
    page.select_option("#sitePlan","Follow-up 30")
    totals=page.locator("#orderTotals tbody tr")
    assert totals.first.locator("td").all_text_contents()==["Fixed","60","20","0","20"]
    assert totals.last.locator("td").all_text_contents()==["Rotating","40","40","0","0"]
    page.fill('[data-calendar="slots"]',"5")
    page.fill('[data-calendar="weeks"]',"1")
    assert totals.last.locator("td").all_text_contents()==["Rotating","0","10","0","5"]
    assert page.locator("#widthChanges tbody tr").first.locator("td").all_text_contents()[1:]==["5","0","5"]
    page.fill('[data-calendar="weeks"]',"8")
    page.fill('[data-calendar="slots"]',"15")
    page.select_option("#sitePlan","Follow-up 34")
    page.fill('[data-calendar="delay"]',"4")
    assert page.is_disabled("#growthReport") and not page.locator("#queuePlans").count()
    page.fill('[data-calendar="delay"]',"1")
    assert access_rows.last.locator("td").all_text_contents()==["34","0","10","70","1.00"]
    assert page.locator("#siteQueue tbody tr").last.locator("td").all_text_contents()==["24","0","10","0","0"]
    assert page.locator("#siteQueue tbody tr").nth(-2).locator("td").all_text_contents()==["23 closed","0","0","0","10"]
    page.fill('[data-calendar="weeks"]',"0")
    assert page.is_disabled("#growthReport") and not page.locator("#sitePlans").count()
    page.fill('[data-calendar="weeks"]',"8")
    assert page.input_value("#sitePlan")=="Follow-up 34"
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    for i in range(2):
        sliders.nth(i).press("Home")
    assert page.locator("#scheduleRates tbody tr").first.locator("td").all_text_contents()[1:4]==["100.00%","0.00%","—"]
    sliders.nth(2).press("Home")
    assert page.is_disabled("#growthReport") and page.locator("#scheduleRates table").count()==0
    sliders.nth(1).press("End")
    page.fill("#baselineNoise","0")
    assert page.is_disabled("#replayCalendar")
    page.fill("#baselineNoise","1.5")
    page.click("#replayCalendar")
    page.wait_for_selector("#replay-coverage")
    page.select_option("#calibrationSubset","disrupted")
    assert "No histories" in page.locator("#calibrationResults tbody tr").first.inner_text()
    assert page.locator("#calibrationResults tbody tr").nth(1).locator("td").nth(1).inner_text()!="0"
    page.select_option("#calibrationSubset","all")
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as download:
        page.click("#growthReport")
    exported=json.loads(download.value.path().read_text())
    site=exported["sharedCalendar"]
    replay=site["replay"]
    assert replay["label"]=="Follow-up 34" and replay["count"]==10000
    for m in range(3):
        for field,fmt in [("absoluteError",".2f"),("coverage",".2%")]:
            cells=page.locator("#replay-"+field+" tbody tr").nth(m).locator("td").all_text_contents()
            assert cells[1:]==[format(replay["totals"][k][m][field],fmt) for k in ("planned","fixed","rotating")]
    assert replay["calibration"]["trainingCount"]==4000
    for i,key in enumerate(["planned","fixed","rotating"]):
        pair=replay["totals"][key][0]["all"]
        cells=page.locator("#calibrationResults tbody tr").nth(i).locator("td").all_text_contents()
        assert cells[:2]==[key,"10000"]
        for j,(field,fmt) in enumerate([("coverage",".2%"),("width",".2f"),("intervalScore",".2f")]):
            assert cells[j+2]==" → ".join(format(pair[k][field],fmt) for k in ("original","adjusted"))
    assert replay["calibration"]["baselineNoise"]==1.5
    for variant in ["plannedBaseline","plannedCurrent","orderBaseline"]:
        page.select_option("#calibrationVariant",variant)
        for i,key in enumerate(["planned","fixed","rotating"]):
            pair=replay["totals"][key][0]["all"]
            cells=page.locator("#calibrationResults tbody tr").nth(i).locator("td").all_text_contents()
            for j,(field,fmt) in enumerate([("coverage",".2%"),("width",".2f"),("intervalScore",".2f")]):
                assert cells[j+2]==" → ".join(format(pair[k][field],fmt) for k in ("original",variant))
    for variant,reference in [("groupCurrent","adjusted"),("groupBaseline","orderBaseline")]:
        page.select_option("#calibrationVariant",variant)
        page.select_option("#calibrationSubset","disrupted")
        assert "No histories" in page.locator("#calibrationResults tbody tr").first.inner_text()
        page.select_option("#calibrationSubset","all")
        for i,key in enumerate(["planned","fixed","rotating"]):
            row=replay["totals"][key][0]
            train=page.locator("#attendanceTraining tbody tr").nth(i).locator("td").all_text_contents()
            assert train==[key,str(row["byAttendance"]["onTime"]["count"]),str(row["byAttendance"]["disrupted"]["count"])]
            cells=page.locator("#calibrationResults tbody tr").nth(i).locator("td").all_text_contents()
            for j,(field,fmt) in enumerate([("coverage",".2%"),("width",".2f"),("intervalScore",".2f")]):
                assert cells[j+2]==" → ".join(format(row["all"][k][field],fmt) for k in (reference,variant))
        assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#baselineNoise","2")
    assert not page.locator("#replay-coverage").count()
    with page.expect_download() as cleared:
        page.click("#growthReport")
    assert "replay" not in json.loads(cleared.value.path().read_text())["sharedCalendar"]
    assert site["uncertainty"]["target"]==38
    forecast=site["uncertainty"]["plans"][1]
    assert forecast["label"]=="Follow-up 34"
    for i,m in enumerate(forecast["metrics"]):
        assert page.locator("#calendarWidths tbody tr").nth(i).locator("td").all_text_contents()==[m["name"]]+[format(m[k],".2f") for k in ["planned","fixed","rotating"]]
        assert m["narrower"]+m["wider"]+m["unchanged"]==80
    assert site["uncertainty"]["generator"]["generatedShare"]==.8
    for i,row in enumerate(forecast["performance"]):
        for field,fmt in [("absoluteError",".2f"),("coverage",".2%")]:
            cells=page.locator("#expected-"+field+" tbody tr").nth(i).locator("td").all_text_contents()
            assert cells[1:]==[format(row[key][field],fmt) for key in ("planned","fixed","rotating")]
    assert site["delay"]==1 and site["closure"]==23
    access=site["plans"][1]["access"]
    assert access["changes"][-1]["gained"]==10 and access["changes"][-1]["meanWait"]==1
    assert sum(p["count"] for p in access["paths"])==80
    assert access["paths"][-1]["actual"][-1]==35
    for plan in site["plans"]:
        assert sum(p["count"] for p in plan["rotating"]["paths"])==80
        for change in plan["rotationEffect"]:
            assert sum(change[key] for key in ["gained","lost","earlier","later","sameWeek","neither"])==80
    assert page.locator("#orderEffects tbody tr").last.locator("td").all_text_contents()==["34","0","0","0","0"]
    queued=site["plans"][1]["queue"]
    assert queued["timeline"][-1]["late"]==10 and queued["timeline"][-1]["usedReadings"]==30
    assert queued["onTime"]+queued["late"]+queued["unserved"]==240
    assert site["histories"]==80 and site["slots"]==15
    assert [r["missedSlots"] for r in site["plans"][:2]]==[40,20]
    assert site["plans"][0]["cost"]==2160 and not site["plans"][0]["fits"]
    budget=exported["sensitivity"]
    assert (budget["visits"],budget["readings"],budget["shift"])==(3,7,1)
    costs=budget["costs"]
    assert costs["minimum"]==15 and costs["budget"]==27 and costs["abdomen"]==5
    assert costs["ledger"][1]["charges"]=={"visit":12,"head":3,"abdomen":10,"femur":2}
    assert costs["ledger"][1]["cost"]==27 and costs["ledger"][1]["fits"]
    assert budget["detector"]=="weight" and budget["target"]==.025
    for direction in budget["directions"]:
        early,late=direction["rows"][:2]
        assert early["captured"]==0 and early["worstGap"]>=late["captured"]>0
        assert early["witness"]["after"]==30
        assert early["worstGap"]==max(row["captured"] for row in direction["rows"])
    mix=exported["unknownTiming"]
    assert mix["weights"]==[0,100,0] and mix["fractions"]==[0,1,0]
    assert mix["schedules"][1]["results"][0]["scores"][0]["weight"]["conditionalDetection"] is None
    page.click("#replayCalendar")
    page.wait_for_selector("#replay-coverage")
    page.click("#equalDates")
    assert page.input_value("#baselineNoise")=="2"
    assert not page.locator("#replay-coverage").count()
    assert page.locator("#dateMix output:not(#shiftValue)").all_text_contents()==["33.33%"]*3
    page.select_option("#scheduleBoundary","26")
    page.click("#scheduleResults summary")
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    print("Paired schedule scores and mobile display passed")
    page.fill("#changePrior","0")
    unchanged=conditional_export()
    assert page.is_disabled("#growthReport") and not page.inner_text("#growthComparison")
    assert unchanged["change"]["changeWeight"]==0
    np.testing.assert_allclose(unchanged["change"]["sizes"],unchanged["adaptive"]["adaptive"]["sizes"])
    page.fill("#changePrior","100")
    certain=conditional_export()
    assert abs(certain["change"]["changeWeight"]-1)<1e-10
    assert certain["paths"]==unchanged["paths"]
    assert [x["logBayesFactor"] for x in certain["change"]["visits"]]==[x["logBayesFactor"] for x in unchanged["change"]["visits"]]
    page.fill("#changePrior","50")
    assert later_history["adaptive"]["retention"]==.5
    assert later_history["adaptive"]["recentWeights"]!=later_history["adaptive"]["weights"]
    assert page.locator("#adaptiveWeights tbody td:last-child").all_inner_texts()==[format(100*x,".2f")+"%" for x in later_history["adaptive"]["recentWeights"]]
    page.fill("#growthRetention","0")
    latest_only=conditional_export()
    page.fill("#growthRetention","1")
    full_memory=conditional_export()
    assert full_memory["adaptive"]["adaptive"]==full_memory["adaptive"]["discounted"]
    assert full_memory["paths"]==latest_only["paths"]==later_history["paths"]
    page.fill("#growthRetention","0.5")
    page.select_option("#individualThrough","26")
    assert conditional_export()==simulated
    page.click("#testChanges")
    page.wait_for_selector("#detectionEmpty")
    page.click("#compareSchedules")
    page.wait_for_selector("#scheduleEmpty")
    assert page.is_disabled("#growthReport")
    page.click("#testChanges")
    page.wait_for_selector("#detectionEmpty")
    assert "after week 26" in page.inner_text("#detectionEmpty")
    print("Detection counts, timing, export, invalidation and unavailable follow-up passed")
    def check_score(index,group,key,m):
        stats=simulated["study"][group][key][m]
        cells=page.locator("#biasScores tbody tr").nth(index).locator("td").all_inner_texts()
        assert cells[1:]==[format(stats[x],".2f") for x in ["absoluteError","width"]]+[format(stats["inside"]/20,".1f")+"%"]
    check_score(1,"independent","sizes",0)
    check_score(2,"selected","sizes",0)
    check_score(5,"selected","offsets",0)
    assert page.is_disabled("#growthReport")
    page.evaluate("()=>{document.querySelector('#growthCheck').click();document.querySelector('#growthCancel').click()}")
    assert "Cancelled" in page.inner_text("#growthProgress")
    # Observe the transient batch marker before starting the run. Waiting for
    # a later animation frame can skip the entire first batch on a busy host.
    page.evaluate("""() => new Promise((resolve,reject)=>{
        const progress=document.querySelector('#growthProgress');
        const observer=new MutationObserver(()=>{
            if(!progress.textContent.includes('1 of 5'))return;
            observer.disconnect();
            clearTimeout(timer);
            const bias=document.querySelector('#biasShare');
            bias.value='75';
            bias.dispatchEvent(new Event('input',{bubbles:true}));
            resolve();
        });
        const timer=setTimeout(()=>{observer.disconnect();reject(Error(progress.textContent));},45000);
        observer.observe(progress,{childList:true,subtree:true,characterData:true});
        document.querySelector('#growthCheck').click();
    })""")
    assert page.input_value("#biasShare")=="75"
    assert page.is_disabled("#growthReport") and page.is_enabled("#growthCheck")
    page.fill("#biasShare","80")
    page.click("#growthCheck")
    page.wait_for_selector("#growthReport:enabled")
    assert page.locator("#growthComparison > table tbody tr").count()==6
    with page.expect_download() as download:
        page.click("#growthReport")
    check=json.loads(download.value.path().read_text())
    assert check["count"]==10000 and len(check["batches"])==5
    assert check["settings"]["pattern"]==[dict(week=r["week"],metric=r["metric"]) for r in simulated["updates"]]
    assert check["settings"]["generatedShare"]==check["settings"]["inputs"]["biasShare"]==.8
    assert check["settings"]["inputs"]["readingNoise"]==[10,5,.5]
    assert "truth" not in check and "values" not in check["settings"]
    for i,b in enumerate(check["batches"]):
        a=b["independent"]["sizes"][0]["absoluteError"]
        z=b["selected"]["sizes"][0]["absoluteError"]
        assert page.locator("#growthComparison > table tbody tr").nth(i).locator("td").all_inner_texts()==[str(i+1)]+[format(v,".3f") for v in [a,z,z-a]]
    print("Additional batches",check["summary"]["sizes"][0])
    assert check["changeStudy"]["changePrior"]==.5
    assert format(check["changeStudy"]["sizes"][0]["absoluteError"],".3f") in page.inner_text("#changeCheck")
    def check_coverage(key,m):
        for i,name in enumerate(["equal","adaptive","discounted"]):
            row=check["summary"][key][m]["persistenceErrors"]["intervals"][name]
            cells=page.locator("#adaptiveCoverage tbody tr").nth(i).locator("td").all_inner_texts()
            assert cells[1:]==[format(row["width"],".3f"),format(100*row["coverage"],".2f")+"%",format(row["intervalScore"],".3f")],(cells,row)
    check_coverage("sizes",0)
    for name in ["adaptive","equal","discounted"]:
        value=check["summary"]["sizes"][0]["persistenceErrors"][name]
        assert format(value,".3f") in page.inner_text("#adaptiveCheck")
    page.click("#growthFactors")
    page.wait_for_function("document.querySelector('#growthProgress').textContent.includes('of 80')")
    page.click("#growthCancel")
    assert page.is_disabled("#growthReport")
    page.click("#growthFactors")
    page.wait_for_selector("#factorResults",timeout=45000)
    with page.expect_download() as download:
        page.click("#growthReport")
    assert download.value.suggested_filename=="growth-factors.json"
    combined=json.loads(download.value.path().read_text())
    assert combined["summary"]==check["summary"] and combined["batches"]==check["batches"]
    study=combined["factorStudy"]
    assert len(study["scenarios"])==16
    assert page.locator("#factorResults table").first.locator("tbody tr").count()==4
    for i,row in enumerate(study["effects"]["sizes"][0]):
        cells=page.locator("#factorResults table").first.locator("tbody tr").nth(i).locator("td").all_inner_texts()
        assert cells==[row["factor"]]+[format(row[k],"+.3f") for k in ["alone","last","contribution"]]
    page.click("#factorResults summary")
    gaps=[scenario["summary"]["sizes"][0]["meanChange"] for scenario in study["scenarios"]]
    assert max(gaps[:8])<0<min(gaps[8:])
    assert page.locator("#factorResults details tbody td:last-child").all_inner_texts()==[format(v,"+.3f") for v in gaps]
    print("Head factor shifts",[(r["factor"],r["contribution"]) for r in study["effects"]["sizes"][0]])
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#individualKind",index=1)
    check_score(2,"selected","rates",0)
    check_bounds("rates",0)
    check_coverage("rates",0)
    assert "millimetres per week" in page.inner_text("#factorResults")
    assert "millimetres per week" in page.inner_text("#growthComparison")
    assert page.is_enabled("#growthReport")
    page.fill("#growthRetention","0.3")
    assert page.is_disabled("#growthReport") and not page.inner_text("#growthComparison")
    page.fill("#growthRetention","0.5")
    page.fill("#biasShare","75")
    assert page.is_disabled("#growthReport") and not page.inner_text("#growthComparison")
    page.fill("#biasShare","80")
    page.fill("#individualId","2000")
    assert conditional_export()["study"]==simulated["study"]
    page.fill("#individualId","1")
    page.click("#resetPrecision")
    reset=conditional_export()
    assert reset["generatedShare"]==.8 and reset["biasShare"]==0
    assert reset["study"]["independent"]==reset["study"]["selected"]
    assert [u["value"] for u in reset["updates"]]==[u["value"] for u in simulated["updates"]]
    page.fill("#generatedShare","0")
    print("Generated bias",simulated["study"]["selected"]["sizes"][0])
    page.click("#resetPrecision")
    assert conditional_export()==partial_growth
    page.select_option("#individualKind",index=1)
    page.select_option("#individualMetric",index=2)
    page.fill("#individualPath","2000")
    assert "millimetres per week" in page.inner_text("#individualPlot")
    assert page.locator("#individualLedger tbody tr").last.locator("td").nth(2).inner_text()==format(partial_growth["updated"][-1]["rates"][2]["mean"],".2f")
    assert "NaN" not in page.inner_html("#individualPlot")
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#individualThrough","18")
    initial_growth=conditional_export()
    assert initial_growth["prior"]==initial_growth["updated"] and not initial_growth["updates"]
    page.fill("#individualId","2000")
    assert conditional_export()["paths"]==initial_growth["paths"]
    page.fill("#individualId","1")
    page.select_option("#individualThrough","26")
    assert conditional_export()["paths"]==partial_growth["paths"]
    print("Growth",initial_growth["updated"][-1]["sizes"][0],partial_growth["updated"][-1]["sizes"][0])
    page.select_option("#modelWeek","22")
    assert "2000 tied" in page.inner_text("#modelResult")
    with page.expect_download() as dl:
        page.click("#saveModels")
    report=json.loads(dl.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(jointModels(r.inputs))===JSON.stringify(r)",report)
    # Compute likelihood of each entire prefix in a single multivariate normal.
    example=report["example"]
    observed=np.array([s["sizes"] for s in example["scans"][1:]])
    ref=np.array(page.evaluate("[20,24,28,32,36].map(w=>measurements.map(m=>velocityAt(m,w)))"))
    offset=observed-(np.array([149,125,26])+4*np.cumsum(ref[:,:,0],axis=0))
    scale=4*ref[:,:,1]
    corr=np.array([[1,.8,.6],[.8,1,.72],[.6,.72,1]])
    assert "Automatic retention" in page.inner_text("#modelResult")
    assert "No measurable separation" in page.inner_text("#modelResult")
    assert report["retentionRules"]==[0,.5,1]
    # Independent batch conditioning on all four readings at once.
    assert edited["actualNoise"]==report["inputs"]["actualNoise"]
    assert edited["noise"]==report["inputs"]["noise"]
    time=np.arange(5)
    serial=.5**np.abs(time[:,None]-time[None,:])
    increments=np.kron(serial,corr)*np.outer(scale.flatten(),scale.flatten())
    accumulate=np.kron(np.tril(np.ones((5,5))),np.eye(3))
    for scenario,share in [(edited,0),(persistent,.8)]:
        cov=accumulate@increments@accumulate.T+9*np.kron(np.ones((5,5)),np.eye(3))
        center=(np.array([149,125,26])+4*np.cumsum(ref[:,:,0],axis=0)).flatten()
        indices=[0,2,3,4]
        system=cov[np.ix_(indices,indices)]+np.diag([100,.25,100,25])
        # Only the head is measured twice. The error covariance is 100 times the share.
        system[0,2]+=100*share
        system[2,0]+=100*share
        cross=np.diag([100,25,.25])[:,[0,2,0,1]]*share
        bias_gain=np.linalg.solve(system,cross.T).T
        residual=[u["value"] for u in scenario["updates"]]-center[indices]
        bias_cov=np.diag([100,25,.25])*share-bias_gain@cross.T
        for m,o in enumerate(scenario["offsets"]):
            expected=bias_gain[m]@residual
            half=1.2815515655446004*np.sqrt(bias_cov[m,m])
            np.testing.assert_allclose([o["low"],o["mean"],o["high"]],
                                       [expected-half,expected,expected+half],rtol=0,atol=1e-8)
        weights=np.linalg.solve(system,cov[indices,:]).T
        center+=weights@([u["value"] for u in scenario["updates"]]-center[indices])
        cov-=weights@cov[indices,:]
        for j,row in enumerate(scenario["updated"][1:]):
            for m in range(3):
                k=3*j+m
                for field in (["sizes","rates"] if j else ["sizes"]):
                    vector=np.eye(15)[k]
                    if field=="rates":
                        vector=(vector-np.eye(15)[k-3])/4
                    avg=vector@center
                    half=1.2815515655446004*np.sqrt(vector@cov@vector)
                    np.testing.assert_allclose([row[field][m][key] for key in ["low","mean","high"]],
                                               [avg-half,avg,avg+half],rtol=0,atol=1e-8)
    print("Independent and persistent errors matched independent batch conditioning")
    # Joint likelihood of each partial history, evaluated without scalar updates.
    for scenario in [edited,persistent,simulated,later_history,latest_only,full_memory]:
        indices=[3*((u["week"]-22)//4)+u["metric"] for u in scenario["updates"]]
        predictions=[]
        conditional=[]
        evidence=[]
        center=(np.array([149,125,26])+4*np.cumsum(ref[:,:,0],axis=0)).flatten()
        residual=np.array([u["value"] for u in scenario["updates"]])-center[indices]
        for persistence in [-.8,0,.8]:
            serial=persistence**np.abs(time[:,None]-time[None,:])
            increments=np.kron(serial,corr)*np.outer(scale.flatten(),scale.flatten())
            cov=accumulate@increments@accumulate.T+9*np.kron(np.ones((5,5)),np.eye(3))
            variance=np.array([100,25,.25])
            design=np.eye(3)[np.array(indices)%3]
            share=scenario["biasShare"]
            system=cov[np.ix_(indices,indices)]+share*design@np.diag(variance)@design.T
            system+=(1-share)*np.diag(design@variance)
            predictions.append(center+cov[:,indices]@np.linalg.solve(system,residual))
            conditional.append(cov-cov[:,indices]@np.linalg.solve(system,cov[indices,:]))
            log=[]
            for n in range(1,len(indices)+1):
                matrix=system[:n,:n]
                r=residual[:n]
                log.append(-.5*(np.linalg.slogdet(matrix)[1]+r@np.linalg.solve(matrix,r)))
            evidence.append(log)
        scores=np.array(evidence).T
        weights=np.exp(scores-scores.max(axis=1,keepdims=True))
        weights/=weights.sum(axis=1,keepdims=True)
        np.testing.assert_allclose([u["weights"] for u in scenario["adaptive"]["history"]],weights,rtol=0,atol=1e-10)
        weeks_seen=np.array([r["week"] for r in scenario["updates"]])
        increments_log=np.diff(scores,axis=0,prepend=np.zeros((1,3)))
        for j,entry in enumerate(scenario["adaptive"]["history"]):
            ages=[len(set(weeks_seen[i:j+1]))-1 for i in range(j+1)]
            powers=np.power(scenario["adaptive"]["retention"],ages)
            discounted=powers@increments_log[:j+1]
            recent=np.exp(discounted-discounted.max())
            recent/=recent.sum()
            np.testing.assert_allclose(entry["recentWeights"],recent,rtol=0,atol=1e-10)
        for name,w in [("adaptive",weights[-1]),("equal",np.ones(3)/3),("discounted",recent)]:
            trajectory=w@np.array(predictions)
            forecast=scenario["adaptive"][name]
            np.testing.assert_allclose(forecast["sizes"],trajectory[-3:],rtol=0,atol=1e-9)
            np.testing.assert_allclose(forecast["rates"],(trajectory[-3:]-trajectory[-6:-3])/4,rtol=0,atol=1e-9)
            for field in ["sizes","rates"]:
                for m in range(3):
                    vector=np.eye(15)[12+m]
                    if field=="rates":
                        vector=(vector-np.eye(15)[9+m])/4
                    components=[NormalDist(vector@mean,np.sqrt(vector@c@vector)) for mean,c in zip(predictions,conditional)]
                    for bound,prob in [("low",.1),("high",.9)]:
                        value=forecast["intervals"][field][m][bound]
                        mass=sum(weight*d.cdf(value) for weight,d in zip(w,components))
                        assert abs(mass-prob)<1e-8,(field,m,bound,mass)
    # Construct a triangular innovations matrix for each switch schedule.
    scenario=later_history
    changes=scenario["change"]
    prior_logs=[]
    prefix_logs={row["week"]:[] for row in changes["visits"] if row["eligible"]}
    predictions=[]
    conditional=[]
    for candidate in changes["models"]:
        boundary=candidate["after"]
        loading=np.eye(5)
        for j in range(1,5):
            p=candidate["later"] if boundary is not None and 18+4*j>=boundary else candidate["before"]
            loading[j]=p*loading[j-1]
            loading[j,j]=np.sqrt(1-p*p)
        increments=np.kron(loading@loading.T,corr)*np.outer(scale.flatten(),scale.flatten())
        cov=accumulate@increments@accumulate.T+9*np.kron(np.ones((5,5)),np.eye(3))
        system=cov[np.ix_(indices,indices)]+share*design@np.diag(variance)@design.T+(1-share)*np.diag(design@variance)
        predictions.append(center+cov[:,indices]@np.linalg.solve(system,residual))
        conditional.append(cov-cov[:,indices]@np.linalg.solve(system,cov[indices,:]))
        for week,terms in prefix_logs.items():
            if boundary is not None and boundary>=week:
                continue
            n=sum(r["week"]<=week for r in scenario["updates"])
            section=system[:n,:n]
            r=residual[:n]
            terms.append((boundary,-.5*(np.linalg.slogdet(section)[1]+r@np.linalg.solve(section,r))))
        prior_logs.append(np.log(.5/(3 if boundary is None else 18))-.5*(np.linalg.slogdet(system)[1]+residual@np.linalg.solve(system,residual)))
    for visit in changes["visits"]:
        if not visit["eligible"]:
            assert visit["logBayesFactor"] is None
            continue
        terms=prefix_logs[visit["week"]]
        constant=[v for t,v in terms if t is None]
        changed=[v for t,v in terms if t is not None]
        ratio=np.mean(np.exp(changed))/np.mean(np.exp(constant))
        assert abs(np.log(ratio)-visit["logBayesFactor"])<1e-9
    print("Independent visit likelihood ratios matched")
    mass=np.exp(prior_logs-np.max(prior_logs))
    mass/=mass.sum()
    np.testing.assert_allclose([m["weight"] for m in changes["models"]],mass,rtol=0,atol=1e-10)
    for field in ["sizes","rates"]:
        for m in range(3):
            vector=np.eye(15)[12+m]
            if field=="rates":
                vector=(vector-np.eye(15)[9+m])/4
            np.testing.assert_allclose(changes[field][m],mass@np.array(predictions)@vector,rtol=0,atol=1e-9)
            components=[NormalDist(vector@mean,np.sqrt(vector@c@vector)) for mean,c in zip(predictions,conditional)]
            for bound,prob in [("low",.1),("high",.9)]:
                value=changes["intervals"][field][m][bound]
                assert abs(sum(w*d.cdf(value) for w,d in zip(mass,components))-prob)<1e-8
    print("Adaptive and change model weights, means and intervals matched joint conditioning")
    previous=np.zeros(3)
    prior=np.ones(3)/3
    rules=np.ones((3,3))/3
    recent=np.zeros(3)
    for n,row in enumerate(example["rows"],1):
        logp=[]
        for p in [-.8,0,.8]:
            def block(i,j):
                return (1+int(i==j))*9*np.eye(3)+sum(np.outer(scale[u],scale[v])*corr*p**abs(u-v)
                    for u in range(i+1) for v in range(j+1))
            cov=np.block([[block(i,j) for j in range(n)] for i in range(n)])
            errors_flat=offset[:n].ravel()
            logp.append(-.5*(np.linalg.slogdet(cov)[1]+errors_flat@np.linalg.solve(cov,errors_flat)))
        # Update mixtures in probability space from independent full-prefix densities.
        likelihood=np.exp(np.array(logp)-previous)
        np.testing.assert_allclose(prior,row["ruleBefore"],atol=1e-10,rtol=0)
        np.testing.assert_allclose(prior@rules@row["predictions"],row["automatic"],atol=1e-10,rtol=0)
        prior*=rules@likelihood
        prior/=prior.sum()
        np.testing.assert_allclose(prior,row["ruleAfter"],atol=1e-10,rtol=0)
        rules=rules**np.array([[0],[.5],[1]])*likelihood
        rules/=rules.sum(axis=1,keepdims=True)
        recent=.5*recent+np.array(logp)-previous
        previous=np.array(logp)
        partial=np.exp(recent-recent.max())
        np.testing.assert_allclose(partial/partial.sum(),row["recentAfter"],rtol=0,atol=1e-10)
        np.testing.assert_allclose(np.array(row["recentBefore"])@row["predictions"],row["discounted"],atol=1e-10,rtol=0)
        weights=np.exp(logp-np.max(logp))
        np.testing.assert_allclose(weights/weights.sum(),row["after"],rtol=0,atol=1e-10)
        np.testing.assert_allclose(np.array(row["before"])@row["predictions"],row["adaptive"],atol=1e-10,rtol=0)
    page.select_option("#switchWeek","26")
    assert page.is_disabled("#saveModels")
    page.click("#runModels")
    page.wait_for_selector("#modelBody:visible")
    assert "No measurable separation" not in page.inner_text("#modelResult")
    assert "Discounted · 7.68" in page.inner_text("#modelResult")
    assert "11.554" in page.inner_text("#siteResults")
    assert "2 scans under per-credit ranking and 83 under rounds" in page.inner_text("#siteResults")
    assert "+1.930" in page.inner_text("#siteResults")
    page.select_option("#siteFocus",index=1)
    assert "13.442" in page.inner_text("#siteResults")
    assert "Largest feasible minimum · 83" in page.inner_text("#siteAccess")
    assert "Network scans · 496 → 400" in page.inner_text("#siteResults")
    page.click("#sweepRun")
    assert "84 settings" in page.inner_text("#sweepStatus")
    page.select_option("#sweepMetric",index=1)
    assert "11.821" in page.inner_text("#sweepChart")
    for selector in ["#sweepPanel","#jointModels"]:
        assert page.locator(selector).evaluate("e=>e.scrollWidth<=e.clientWidth"),page.locator(selector).evaluate("e=>[e.clientWidth,e.scrollWidth,...[...e.querySelectorAll('*')].filter(c=>c.scrollWidth>e.clientWidth).map(c=>[c.tagName,c.id,c.scrollWidth])]")
    page.select_option("#sweepAxis","credits")
    assert page.is_hidden("#sweepPanel")
    page.click("#sweepRun")
    assert "3701 settings" in page.inner_text("#sweepStatus")
    assert "From 600 credits onward" in page.inner_text("#sweepStatus")
    page.fill("#sweepIndex","201")
    with page.expect_download() as dl:
        page.click("#sweepSave")
    sweep=json.loads(dl.value.path().read_text())
    assert len(sweep["rows"])==3701 and sweep["rows"][201]["credits"]==501
    print("Sweep samples",[(r["credits"],r["scans"],r["spent"],round(r["errors"][0][1],3),round(r["errors"][1][1],3)) for r in sweep["rows"] if r["credits"] in (300,500,501,600,700,4000)])
    page.click("#sweepApply")
    assert page.input_value("#siteInputcredits")=="501" and page.is_hidden("#sweepPanel")
    with page.expect_download() as dl:
        page.click("#saveModels")
    plan501=json.loads(dl.value.path().read_text())["capacity"]["hospitals"]["policies"]["guaranteed"]
    assert plan501["counts"]==sweep["rows"][201]["counts"]
    np.testing.assert_allclose(plan501["errors"],sweep["rows"][201]["errors"],atol=1e-10,rtol=0)
    page.fill("#siteInputcredits","500")
    assert page.locator("#teamMap button").count()==25
    assert page.input_value("#teamMinimum")=="50"
    assert "Only the combined increase" in page.inner_text("#teamDetail")
    assert page.locator("#teamMap [aria-pressed=true]").inner_text()=="400"
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as dl:
        page.click("#teamExport")
    staff=json.loads(dl.value.path().read_text())
    assert len(staff["grid"]["layers"])==3
    cell=staff["grid"]["layers"][1]["rows"][2][2]
    print("Staffing",cell["plan"]["counts"],cell["gains"])
    assert cell["gains"]=={"shift":0,"funding":0,"both":50}
    assert cell["plan"]["counts"]==[50,133,86,131]
    def local_report():
        # Pace repeated browser downloads. Keep a real download and the original timeout for every check.
        page.wait_for_timeout(500)
        with page.expect_download() as dl:
            page.click("#localExport")
        return json.loads(dl.value.path().read_text())["study"]
    local=local_report()
    assert local["shifts"]==[1,1,2,4]
    assert local["pooled"]["plan"]==cell["plan"]
    assert local["local"]["plan"]["counts"]==[50,50,100,200]
    for key in ["local","limited","pooled"]:
        row=local[key]
        print(key,row["plan"]["counts"],row["shared"],row["plan"]["errors"][0])
    page.select_option("#localFrom","1")
    page.click("#localMove")
    assert page.is_disabled("#localMove")
    assert "50 units used" in page.inner_text("#localResults")
    page.fill("#localShare","49")
    assert "needs 1 more unit" in page.inner_text("#localResults")
    moved=local_report()
    assert moved["shifts"]==[0,2,2,4] and moved["limited"]["plan"] is None
    assert moved["pooled"]["plan"]==cell["plan"]
    page.fill("#localShare","50")
    page.select_option("#localTo","1")
    for source,moves in [("4",3),("3",1),("2",2)]:
        page.select_option("#localFrom",source)
        for _ in range(moves):
            page.click("#localMove")
    scarce=local_report()
    assert scarce["shifts"]==[6,0,1,1]
    print("Road default",local["road"]["plan"]["counts"],local["road"]["plan"]["spent"],local["road"]["transfers"])
    assert scarce["road"]["plan"]["scans"]==250
    assert scarce["road"]["transferCost"]==50
    page.select_option("#trafficRoad","1-2")
    page.fill("#trafficRate","5")
    page.fill("#trafficLoad","50")
    comparison=local_report()
    assert comparison["traffic"]["missed"]==50
    assert comparison["adaptiveTraffic"]["missed"]==40
    assert comparison["adaptiveTraffic"]["rerouted"]==30
    assert "Adaptive routes · 210 of 250 scans completed" in page.inner_text("#trafficResults")
    page.click("#visitRun")
    page.wait_for_selector("#visitDetail:visible")
    page.fill("#visitPath","1998")
    page.select_option("#visitMetric",index=2)
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert page.locator("#visitRows svg circle").count()==10
    assert "NaN" not in page.inner_html("#visitRows")
    visits=local_report()["visits"]
    assert visits["counts"]==comparison["adaptiveTraffic"]["counts"]
    assert visits["example"]["id"]==1998
    assert visits["weeks"]==[22,26,30,34,38]
    for key,n in [("repeat",210),("rotate",840)]:
        policy=visits["policies"][key]
        assert policy["reached"]==n
        assert [r["seen"] for r in policy["rows"]]==[210]*4+[0]
        print(key,policy["rows"][-1])
    outage=page.get_by_label("Week 26 site 1 slots")
    assert outage.input_value()=="100"
    outage.fill("101")
    assert page.is_disabled("#visitRun") and page.is_hidden("#visitDetail")
    assert local_report()["visits"] is None
    outage.fill("0")
    page.click("#visitRun")
    page.wait_for_selector("#visitDetail:visible")
    reduced=local_report()["visits"]
    assert reduced["calendar"][1]==[0,10,50,50]
    assert reduced["reference"]==visits["masks"]
    assert reduced["policies"]["rotate"]["reached"]==740
    for key in ["repeat","rotate"]:
        policy=reduced["policies"][key]
        assert [r["seen"] for r in policy["rows"]]==[210,110,210,210,0]
        assert policy["sites"][1:]==visits["policies"][key]["sites"][1:]
        assert policy["rows"][1]["metrics"]==visits["policies"][key]["rows"][1]["metrics"]
        site=policy["sites"][0]
        assert site["changed"]==(100 if key=="repeat" else 300)
        for metric in site["metrics"]:
            assert metric["closer"]+metric["farther"]<=site["changed"]
            assert abs((metric["increase"]-metric["reduction"])/500-(metric["error"]-metric["referenceError"]))<1e-10
        print("Outage",key,site["metrics"][0])
    path=next(i+1 for i,mask in enumerate(reduced["reference"]) if i%4==0 and mask["rotate"][3])
    page.fill("#visitPath",str(path))
    example=local_report()["visits"]["example"]
    assert example["original"]["rotate"][3]["observed"]
    assert not example["traces"]["rotate"][3]["observed"]
    assert example["original"]["rotate"][-1]["forecast"]!=example["traces"]["rotate"][-1]["forecast"]
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#visitMetric",index=0)
    page.click("#recoverRun")
    page.wait_for_selector("#recoverOutput table")
    blocked=local_report()["visits"]["recovery"]
    assert blocked["resources"]["staff"]==150
    assert blocked["resources"]["credits"]==blocked["resources"]["siteSlots"]==0
    assert len(blocked["selected"]["plan"]["pending"])==100
    assert blocked["selected"]["plan"]["rows"][2]["budget"]["binding"]==["credits","slots"]
    page.fill("#recoverSlots","100")
    page.fill("#recoverCredits","225")
    assert local_report()["visits"]["recovery"] is None
    page.click("#recoverRun")
    page.wait_for_selector("#recoverOutput table")
    partial=local_report()["visits"]["recovery"]
    assert [len(r["recovered"]) for r in partial["selected"]["plan"]["rows"]]==[0,0,50,25]
    assert partial["selected"]["plan"]["remaining"]=={"credits":0,"slots":25,"shifts":0}
    assert all(b["changed"]==75 for b in partial["batches"])
    print("Partial recovery",partial["batches"][0]["metrics"][0])
    page.fill("#recoverCredits","300")
    page.click("#recoverRun")
    page.wait_for_selector("#recoverOutput table")
    recovery=local_report()["visits"]["recovery"]
    assert "300 credits" in page.inner_text("#recoverOutput")
    assert len(recovery["batches"])==5
    assert [r["waiting"] for r in recovery["selected"]["plan"]["rows"]]==[0,100,50,0]
    assert len(recovery["selected"]["baseline"]["pending"])==100
    assert "6.0 weeks" in page.inner_text("#recoverOutput")
    assert page.locator("#recoveredPath option").count()==100
    page.select_option("#recoveredPath",index=99)
    delayed=local_report()["visits"]["recovery"]["example"]
    assert delayed["appointment"]["week"]==34
    assert delayed["before"][3]["forecast"]==delayed["after"][3]["forecast"]
    assert delayed["before"][4]["forecast"]!=delayed["after"][4]["forecast"]
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    print("Head recovery",[(b["batch"],b["changed"],b["metrics"][0]["before"],b["metrics"][0]["after"]) for b in recovery["batches"]])
    page.select_option("#visitMetric",index=2)
    assert "Femur length" in page.inner_text("#recoverOutput") and page.input_value("#recoveredPath")=="99"
    page.fill("#reserveSlots","501")
    assert page.is_disabled("#recoverRun") and local_report()["visits"]["recovery"] is None
    page.fill("#reserveSlots","50")
    page.select_option("#recoverySite","2")
    page.click("#recoverRun")
    page.wait_for_selector("#recoverOutput table")
    unaffected=local_report()["visits"]["recovery"]
    assert all(b["changed"]==0 and all(m["before"]==m["after"] for m in b["metrics"]) for b in unaffected["batches"])
    page.get_by_label("Week 26 site 3 slots").fill("0")
    page.click("#visitRun")
    page.wait_for_selector("#visitDetail:visible")
    page.select_option("#recoverySite","0")
    assert page.is_visible("#recoveryFloor")
    page.fill("#recoveryFloor","-1")
    assert page.is_disabled("#recoverRun")
    page.fill("#recoveryFloor","25")
    page.fill("#recoverCredits","120")
    assert page.locator("#holdWeek option").all_text_contents()==["26","30","34"]
    assert page.input_value("#holdWeek")=="34"
    page.fill("#holdCredits","121")
    assert page.is_disabled("#recoverRun")
    page.fill("#holdCredits","60")
    page.fill("#recoverShifts","1")
    page.click("#recoverRun")
    page.wait_for_selector("#recoverOutput table")
    shared=local_report()["visits"]["recovery"]
    assert shared["site"]==0 and len(shared["batches"])==5
    plan=shared["selected"]["plan"]
    assert plan["remaining"]=={"credits":0,"shifts":0,"slots":70}
    assert [s["served"] for s in plan["rows"][2]["budget"]["sites"]]==[30,0,30,0]
    assert [r["waiting"] for r in plan["rows"]]==[0,150,90,90]
    assert len(plan["masks"])==2000
    for batch in shared["batches"]:
        assert [s["changed"] for s in batch["sites"]]==[30,0,30,0]
        for j,metric in enumerate(batch["metrics"]):
            assert abs(sum(s["metrics"][j]["after"] for s in batch["sites"])/4-metric["after"])<1e-10
            assert sum(s["metrics"][j]["insideAfter"] for s in batch["sites"])==metric["insideAfter"]
    print("Shared recovery",shared["batches"][0]["metrics"][0])
    assert page.locator("#recoveredPath option").count()==60
    assert "Matched recovery policies" in page.inner_text("#recoverOutput")
    for b in shared["batches"]:
        oldest,cheap,floor,held,adaptive=b["alternatives"]
        assert adaptive["policy"]=="adaptive" and adaptive["outcomes"]["recovered"]==56
        assert [s["changed"] for s in adaptive["sites"]]==[31,0,25,0]
        assert held["policy"]=="hold"
        assert held["outcomes"]["recovered"]==50 and held["outcomes"]["spent"]==120
        assert [s["changed"] for s in held["sites"]]==[35,0,15,0]
        assert held["outcomes"]["waitWeeks"]==1480
        assert floor["policy"]=="floor"
        assert floor["outcomes"]["recovered"]==70
        assert [s["changed"] for s in floor["sites"]]==[25,0,45,0]
        assert oldest["metrics"]==b["metrics"]
        assert oldest["outcomes"]["waitWeeks"]==1320
        assert cheap["outcomes"]["waitWeeks"]==1216
        assert cheap["outcomes"]["spent"]==119
        assert [s["changed"] for s in cheap["sites"]]==[23,0,50,0]
        assert all(m["before"]==ref["before"] for m,ref in zip(cheap["metrics"],b["metrics"]))
    page.select_option("#recoveryPolicy","cheapest")
    assert page.locator("#recoveredPath option").count()==73
    page.select_option("#recoveredPath",index=72)
    page.select_option("#visitMetric",index=0)
    inspected=local_report()["visits"]["recovery"]
    assert inspected["example"]["policy"]==inspected["view"]=="cheapest"
    assert inspected["example"]["index"]==72
    print("Policy comparison",page.locator("#recoverOutput table").nth(2).inner_text())
    assert inspected["selected"]["cheapest"]["rows"][2]["budget"]["floor"]["gaps"]==[2,0,0,0]
    page.select_option("#recoveryPolicy","floor")
    assert page.locator("#recoveredPath option").count()==70
    assert "80 credits · 1 shift · 0 slots" in page.inner_text("#recoverOutput")
    floor_report=local_report()["visits"]["recovery"]
    assert floor_report["view"]=="floor" and floor_report["minimum"]==25
    floor_rows=floor_report["selected"]["floor"]["rows"]
    assert floor_rows[2]["budget"]["floor"]["maximum"]==30
    assert floor_rows[2]["budget"]["floor"]["gaps"]==[0]*4
    assert floor_rows[3]["budget"]["floor"]["maximum"]==0
    assert floor_rows[3]["budget"]["floor"]["gaps"]==[25,0,5,0]
    print("Minimum policy",floor_rows[3]["budget"]["floor"])
    page.select_option("#recoveryPolicy","hold")
    assert page.locator("#recoveredPath option").count()==50
    assert "10 delayed" in page.inner_text("#recoverOutput")
    held_report=local_report()["visits"]["recovery"]
    assert held_report["selected"]["reservation"]["counts"]==dict(gained=10,lost=30,earlier=0,delayed=10,unchanged=30)
    rows=held_report["selected"]["hold"]["rows"]
    assert [r["budget"]["opening"]["credits"] for r in rows]==[60,60,60,60]
    assert [r["budget"]["released"] for r in rows]==[False,False,False,True]
    assert rows[2]["budget"]["totalLeft"]["credits"]==60
    assert rows[2]["budget"]["floor"]["maximum"]==15
    assert rows[2]["budget"]["floor"]["ifReleased"]["maximum"]==30
    assert "would allow a maximum of 30" in page.inner_text("#recoverOutput")
    assert "ifReleased" not in rows[3]["budget"]["floor"]
    assert rows[3]["budget"]["totalLeft"]["credits"]==0
    print("Reserved",held_report["selected"]["reservation"]["counts"])
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#recoveryPolicy","adaptive")
    assert page.locator("#recoveredPath option").count()==56
    assert "Resources unlocked each visit" in page.inner_text("#recoverOutput")
    adaptive_result=local_report()["visits"]["recovery"]
    adaptive_rows=adaptive_result["selected"]["adaptive"]["rows"]
    assert [row["budget"]["decision"]["amount"]["credits"] for row in adaptive_rows]==[0,0,40,20]
    assert adaptive_rows[2]["budget"]["held"]["credits"]==20
    assert adaptive_rows[2]["budget"]["decision"]["before"]==15
    assert adaptive_rows[2]["budget"]["floor"]["maximum"]==25
    assert adaptive_result["selected"]["adaptive"]["remaining"]["credits"]==2
    print("Adaptive",adaptive_result["selected"]["earlyRelease"]["counts"])
    page.select_option("#recoveryPolicy","oldest")
    assert page.locator("#recoveredPath option").count()==60
    assert page.input_value("#recoveredPath")=="0"
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert page.input_value("#outageThrough")=="26"
    page.fill("#outageChance","101")
    assert page.is_disabled("#outageRun")
    page.fill("#outageChance","25")
    page.click("#outageRun")
    page.wait_for_selector("#outageResult table")
    result=local_report()["visits"]["recovery"]["uncertainty"]
    assert [p["weight"] for p in result["paths"]]==[.5625,.1875,.1875,.0625]
    assert result["paths"][0]["outages"]==[]
    assert result["paths"][-1]["outages"]==[30,34]
    for rule,j in [("floor",2),("hold",3),("adaptive",4)]:
        planned=shared["batches"][0]["alternatives"][j]
        reference=result["paths"][0][rule]
        assert reference["waiting"]==planned["outcomes"]["waiting"]
        assert abs(reference["metrics"][0]["error"]-planned["metrics"][0]["after"])<1e-9
        for p in result["paths"]:
            assert p[rule]["weekly"][:2]==reference["weekly"][:2]
        assert result["expected"][rule]["waiting"]==sum(p[rule]["waiting"]*p["weight"] for p in result["paths"])
    print("Disruptions",page.inner_text("#outageResult"))
    page.select_option("#visitMetric",index=2)
    assert "Femur length" in page.inner_text("#outageResult")
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#outagePartner","3")
    assert page.is_visible("#outagePair")
    page.fill("#outageShared","101")
    assert page.is_disabled("#outageRun")
    page.fill("#outageShared","50")
    page.click("#outageRun")
    page.wait_for_selector("#outageResult table")
    paired=local_report()["visits"]["recovery"]["uncertainty"]
    assert len(paired["paths"])==16
    assert paired["simultaneous"]==1-(1-.15625)**2
    assert paired["independent"]["simultaneous"]==1-(1-.0625)**2
    assert page.locator("#outageResult svg path[stroke-width]").count()==6
    assert "NaN" not in page.inner_html("#outageResult")
    for rule in ["floor","hold"]:
        assert paired["independent"]["expected"][rule]["percentile95"]==310
        assert paired["expected"][rule]["percentile95"]==350
    print("Paired",page.inner_text("#outageResult")[:660])
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#outagePersistence","101")
    assert page.is_disabled("#outageRun")
    assert local_report()["visits"]["recovery"]["uncertainty"] is None
    page.fill("#outagePersistence","75")
    page.click("#outageRun")
    page.wait_for_selector("#outageResult table")
    persistent=local_report()["visits"]["recovery"]["uncertainty"]
    assert persistent["fresh"]["expected"]==paired["expected"]
    assert persistent["independent"]==paired["independent"]
    assert persistent["consecutive"]==.75*(.5-.15625)+.25*paired["consecutive"]
    assert persistent["scenario"]["persistence"]==75
    assert "Disruptions across visits" in page.inner_text("#outageResult")
    assert page.locator("#outageResult svg path[stroke-width]").count()==6
    print("Adaptive uncertainty",persistent["adaptiveVsHold"],persistent["expected"]["adaptive"]["waiting"])
    assert "Adaptive releases early" in page.inner_text("#outageResult")
    assert abs(sum(persistent["adaptiveVsHold"][k] for k in ["less","equal","more"])-1)<1e-10
    print("Persistence",page.inner_text("#outageResult")[:450])
    print("Forecast",[(k,persistent["expected"][k]["metrics"][0]) for k in ("floor","hold")])
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#outageSite","3")
    assert page.input_value("#outagePartner")=="0" and page.is_hidden("#outagePair")
    page.fill("#outageChance","0")
    assert local_report()["visits"]["recovery"]["uncertainty"] is None
    page.click("#outageRun")
    page.wait_for_selector("#outageResult table")
    assert len(local_report()["visits"]["recovery"]["uncertainty"]["paths"])==1
    page.select_option("#holdWeek","30")
    assert page.is_hidden("#outagePanel")
    assert local_report()["visits"]["recovery"] is None
    page.fill("#recoveryFloor","31")
    assert local_report()["visits"]["recovery"] is None and page.is_enabled("#recoverRun")
    page.click("#visitReset")
    assert outage.input_value()=="100" and page.is_disabled("#visitReset")
    page.evaluate("""() => {
        document.querySelector('#visitRun').click();
        const cell=document.querySelector('#visitCalendar input');
        cell.value='1';
        cell.dispatchEvent(new Event('input'));
    }""")
    assert page.is_enabled("#visitRun") and page.is_hidden("#visitDetail")
    assert local_report()["visits"] is None
    page.select_option("#visitRoads","traffic")
    assert page.is_hidden("#visitDetail") and local_report()["visits"] is None
    page.click("#visitRun")
    page.wait_for_selector("#visitDetail:visible")
    assert local_report()["visits"]["policies"]["rotate"]["reached"]==800
    page.fill("#trafficRate","25")
    assert page.is_hidden("#visitDetail") and local_report()["visits"] is None
    page.fill("#trafficLoad","0")
    page.check("#blockRoad12")
    page.fill("#roaddeadline","55")
    detour=local_report()["network"]
    assert detour["current"]["transfers"][0]["via"]==[1,3,2]
    assert detour["current"]["plan"]["scans"]==250
    assert "1 → 3 → 2" in page.inner_text("#networkResult")
    page.select_option("#trafficRoad","1-3")
    assert "225 of 250 scans completed" in page.inner_text("#trafficResults")
    page.fill("#trafficLoad","10")
    assert "215 of 250 scans completed" in page.inner_text("#trafficResults")
    queued=local_report()["traffic"]
    assert queued["shortfall"]==[0,35,0,0] and queued["spent"]==detour["current"]["plan"]["spent"]==500
    assert queued["summaries"][0]["last"]==65
    print("Queued network errors",queued["errors"][0])
    page.fill("#trafficLoad","0")
    page.fill("#trafficRate","50")
    free=local_report()["traffic"]
    assert free["missed"]==0
    np.testing.assert_allclose(free["errors"],detour["current"]["plan"]["errors"],atol=1e-10,rtol=0)
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.fill("#roaddeadline","54")
    unavailable=local_report()["network"]
    assert "No feasible plan" in page.inner_text("#trafficResults")
    assert unavailable["current"]["plan"] is None and unavailable["open"]["plan"]["scans"]==250
    page.fill("#roaddeadline","60")
    page.check("#blockRoad13")
    assert "Minimum unavailable" in page.inner_text("#networkResult")
    assert local_report()["network"]["current"]["maximum"]==33
    page.check("#blockRoad23")
    page.check("#blockRoad24")
    assert local_report()["network"]["current"]["maximum"]==0
    page.check("#blockRoad34")
    assert page.is_disabled("#trafficRoad") and page.is_disabled("#trafficLoad")
    assert local_report()["traffic"] is None and local_report()["adaptiveTraffic"] is None
    page.click("#openRoads")
    assert page.is_disabled("#openRoads") and not page.is_checked("#blockRoad12")
    assert local_report()["network"]["current"]==scarce["network"]["open"]
    page.fill("#roaddeadline","19")
    assert "50 units without a reachable donor" in page.inner_text("#roadResults")
    assert local_report()["road"]["plan"] is None
    page.fill("#roaddeadline","20")
    assert local_report()["road"]["transfers"]==[{"from":1,"to":2,"units":50,"distance":10,"minutes":20,"credits":50}]
    page.fill("#roadfee","5")
    assert "50 credits including fees" in page.inner_text("#roadResults")
    page.fill("#roadfee","0")
    page.fill("#roadradius","9")
    assert "Minimum unavailable" in page.inner_text("#roadResults")
    page.fill("#roadradius","60")
    page.fill("#roaddelay","0")
    page.fill("#roaddeadline","60")
    assert local_report()["road"]["plan"]==scarce["limited"]["plan"]
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert scarce["limited"]["plan"]["scans"]==250 and scarce["pooled"]["plan"]["scans"]==400
    assert "Unused work capacity · 150 scans" in page.inner_text("#localResults")
    page.fill("#localShare","2000")
    assert local_report()["limited"]["plan"]==cell["plan"]
    page.fill("#localShare","50")
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.click('#teamMap [data-cell="10-600"]')
    assert "All facility slots are filled" in page.inner_text("#teamDetail")
    assert page.locator("#teamDetail").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#teamMinimum","75")
    page.click('#teamMap [data-cell="8-300"]')
    assert "Minimum unavailable" in page.inner_text("#teamDetail")
    page.fill("#teamRate","25")
    assert "Minimum unavailable" in page.inner_text("#teamDetail")
    page.fill("#teamCount","20")
    assert "Minimum unavailable" not in page.inner_text("#teamDetail")
    page.fill("#teamRate","50")
    page.fill("#teamCount","8")
    page.fill("#siteInputminimum","150")
    page.click("#sweepRun")
    assert "No budget" in page.inner_text("#sweepStatus") and page.is_hidden("#sweepPanel")
    status=page.inner_text("#siteAccess")
    assert "100 network slots" in status and "400 network credits" in status and "50 additional slots" in status
    assert "Minimum versus" not in page.inner_text("#siteResults")
    page.click("#siteMaximum")
    assert page.input_value("#siteInputminimum")=="83" and "Minimum met" in page.inner_text("#siteAccess")
    assert page.is_disabled("#siteMaximum")
    with page.expect_download() as dl:
        page.click("#saveModels")
    guaranteed=json.loads(dl.value.path().read_text())
    plan=guaranteed["capacity"]["hospitals"]["policies"]["guaranteed"]
    assert min(plan["counts"])==83 and plan["spent"]==500
    assert page.evaluate("r=>JSON.stringify(jointModels(r.inputs))===JSON.stringify(r)",guaranteed)
    page.fill("#siteInputlimit","0")
    assert "Infeasible" in page.inner_text("#siteAccess")
    assert page.locator("#siteResults table").nth(1).locator("tbody td:nth-child(2)").all_text_contents()==["0"]*4
    page.fill("#siteInputcost","4")
    page.fill("#siteInputcredits","250")
    assert page.locator("#siteResults table").first.locator("tbody td:nth-child(2)").all_text_contents()==["250"]*4
    assert page.locator("#jointModels").evaluate("e=>e.scrollWidth<=e.clientWidth")
    with page.expect_download() as dl:
        page.click("#saveModels")
    switched=json.loads(dl.value.path().read_text())
    assert switched["inputs"]["hospitals"]=={"credits":250,"cost":4,"limit":0,"minimum":83}
    assert "guaranteed" not in switched["capacity"]["hospitals"]["policies"]
    assert not switched["capacity"]["hospitals"]["access"]["feasible"]
    assert switched["capacity"]["hospitals"]["policies"]["rounds"]["counts"][0]==0
    assert switched["inputs"]["transition"]=={"after":26,"persistence":.8}
    assert switched["weeks"][:2]==report["weeks"][:2]
    assert page.evaluate("r=>JSON.stringify(jointModels(r.inputs))===JSON.stringify(r)",switched)
    assert "11.391" in page.inner_text("#capacityResult")
    assert len(set(switched["capacity"]["selected"]["ranked"]))==500
    page.fill("#scanSlots","0")
    assert not page.inner_text("#trafficResults")
    assert not page.inner_text("#networkResult")
    assert not page.inner_text("#roadResults")
    assert not page.inner_text("#localResults")
    assert not page.inner_text("#teamDetail")
    assert not page.inner_text("#siteResults")
    assert not page.inner_text("#capacityResult") and page.is_disabled("#saveModels")
    page.click("#runModels")
    page.wait_for_selector("#modelBody:visible")
    table=page.locator("#capacityResult tbody tr")
    cells=[row.locator("td").all_text_contents()[1:] for row in table.all()]
    assert len(cells)==5 and cells[0]==cells[1]==cells[2]==cells[3] and cells[4]!=cells[0]
    page.fill("#retainEvidence","1")
    assert page.is_disabled("#saveModels") and not page.inner_text("#modelResult")
    page.fill("#actualNoise","5")
    assert page.is_disabled("#saveModels") and not page.inner_text("#modelResult")
    page.select_option("#visit","3")
    assert page.is_disabled("#runModels") and not errors,errors
    browser.close()
    print("Full-prefix likelihood, mobile controls, cancellation, export and rewind passed")
