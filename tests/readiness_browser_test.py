import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

url=(Path(__file__).resolve().parent.parent / "pages" / "index.html").resolve().as_uri()
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,args=["--disable-gpu"])
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url+"#readiness")
    assert page.locator("#weeklyTotals tbody tr").first.locator("td").all_text_contents()==["0","70","0","15","5"]
    assert page.locator("#weeklyTotals tbody tr").last.locator("td").all_text_contents()==["10","145","50","0","15"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert page.locator("#readiness").evaluate("e=>e.scrollWidth<=e.clientWidth")
    assert page.locator("#supplyRisk tbody tr").first.locator("td").all_text_contents()==["0","37.00%","3.40","15","0.00"]
    assert page.locator("#supplyCases tbody tr").count()==4
    page.click("#runPair")
    assert "No forecast is selected" in page.inner_text("#learningResults")
    assert "Set travel above zero" in page.inner_text("#forecastCheck")
    assert page.locator("#pairTotals tbody tr").nth(3).locator("td").all_text_contents()==["Both in the same week","26.03%","56.24%"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert page.locator("#aidTotals tbody tr").first.locator("td").all_text_contents()==["Mean combined packs short","29.14","31.91"]
    assert page.locator("#aidTotals tbody tr").last.locator("td").all_text_contents()==["Either hospital loses ground","19.24%","5.72%"]
    for key,value in dict(delay=1,linkStart=24,linkWeeks=2).items():
        page.fill(f'[data-pair="{key}"]',str(value))
    page.click("#runPair")
    assert page.locator("#donorResults tbody tr").count()==3
    assert page.locator("#donorResults tbody tr").nth(1).locator("td").all_text_contents()==["5","1.07","32.50","58.71%","5.83%"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as donor:
        page.click("#saveReadiness")
    saved=json.loads(donor.value.path().read_text())["pair"]
    assert saved["settings"]["delay"]==1 and saved["settings"]["linkStart"]==24
    assert [r["protect"] for r in saved["donorComparison"]]==[0,5,10]
    assert saved["donorComparison"][1]["meanShort"]==saved["selected"]["aid"]["meanShort"]
    page.fill('[data-pair="delay"]',"2")
    page.fill('[data-pair="linkStart"]',"-1")
    page.fill('[data-pair="secondStock"]',"5")
    page.click("#runPair")
    assert page.locator("#incomingTotals tbody tr").first.locator("td").all_text_contents()==["Mean packs sent","6.94","4.07","6.94"]
    assert page.locator("#incomingTotals tbody tr").nth(2).locator("td").all_text_contents()==["Mean short at second hospital","41.55","44.42","41.55"]
    assert page.locator("#forecastCheck table").count()==2
    assert page.locator("#forecastCheck table").first.locator("tbody tr").nth(1).locator("td").all_text_contents()==["Mean receipts","2.19","5.51","3.35"]
    assert page.locator("#forecastCheck table").last.locator("tbody tr").first.locator("td").all_text_contents()==["Latest receipt","1.94","2.68","0.01"]
    assert "57.34%" in page.inner_text("#incomingResults")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as incoming:
        page.click("#saveReadiness")
    check=json.loads(incoming.value.path().read_text())["pair"]["forecastCheck"]["second"]
    assert abs(check["expectedCount"]-5.15)<1e-9
    assert check["example"]["observed"]["week"]==check["example"]["history"][-1]["week"]+2
    comparison=json.loads(incoming.value.path().read_text())["pair"]["selected"]
    assert comparison["incoming"]["fewerWithoutSiteLoss"]==0
    assert comparison["incoming"]["meanShort"]==comparison["aid"]["meanShort"]
    assert comparison["arrival"]["meanShort"]==comparison["aid"]["meanShort"]
    for key,value in dict(secondStock=8,protect=0,transfer=10).items():
        page.fill(f'[data-pair="{key}"]',str(value))
    page.click("#runPair")
    assert page.locator("#forecastCheck table").last.locator("tbody tr").last.locator("td").nth(2).inner_text()=="4.19"
    assert page.locator("#learningTotals tbody tr").nth(3).locator("td").all_text_contents()==["Mean combined shortfall","52.52","52.44"]
    assert "6.46%" in page.inner_text("#learningResults")
    assert page.locator("#policyTotals tbody tr").nth(1).locator("td").all_text_contents()==["Mean receipts","8.49","19.30","30.89","50.19"]
    assert page.locator("#policyChanges tbody tr").nth(1).locator("td").all_text_contents()==["Mean receipts","56.86%","2.05%","35.05%"]
    assert "50.12" in page.inner_text("#policyResults")
    page.click("#runShift")
    shifted=page.locator("#shiftTotals tbody tr").nth(1).locator("td").all_text_contents()
    assert page.input_value('[data-shift="shared"]')=="25"
    assert shifted[:3]==["Mean receipts","50.19","84.49"],(shifted,page.inner_text("#shiftResults"))
    assert "Starting week 24" in page.inner_text("#shiftResults")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#runGrid")
    assert "57 settings" in page.inner_text("#gridResults")
    assert page.locator("#gridTotals tbody tr").nth(1).locator("td").all_text_contents()==["Mean receipts","125.4498","0.0000"]
    page.click("#gridResults summary")
    assert "Week 20" in page.inner_text("#gridResults")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as scored:
        page.click("#saveReadiness")
    selection=json.loads(scored.value.path().read_text())["pair"]
    assert selection["shift"]["locked"]=="average" and selection["shift"]["changed"]["newMass"]==0
    assert selection["grid"]["lowestRegret"]==["average","adjusted"]
    assert len(selection["grid"]["rows"])==57
    page.click("#runMidpoints")
    assert "209 settings" in page.inner_text("#gridResults")
    assert page.locator("#gridDelta tbody tr").count()==4
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as expanded:
        page.click("#saveReadiness")
    grid=json.loads(expanded.value.path().read_text())["pair"]["grid"]
    assert grid["midpoints"] and grid["endpointOnly"]["count"]==57
    assert grid["rows"][:57]==selection["grid"]["rows"] and len(grid["rows"])==209
    page.fill('[data-shift="after"]',"3")
    assert page.locator("#gridTotals").count()==1 and page.inner_text("#shiftResults")==""
    page.fill('[data-shift="after"]',"4")
    page.fill('[data-shift="shared"]',"90")
    page.click("#runShift")
    assert page.locator("#shiftTotals tbody tr").nth(1).locator("td").nth(2).inner_text()=="84.52"
    page.fill('[data-shift="after"]',"8")
    assert page.inner_text("#shiftResults")=="" and page.locator("#policyTotals").count()==1
    page.click("#runShift")
    assert "whole number" in page.inner_text("#shiftResults")
    with page.expect_download() as cleared:
        page.click("#saveReadiness")
    assert not {"shift","grid"}.intersection(json.loads(cleared.value.path().read_text())["pair"])
    policies=selection["selected"]["policies"]
    assert policies["leaders"]==["average","adjusted"] and policies["hindsight"]<policies["minimum"]
    assert selection["selected"]["learning"]["improved"]>0 and selection["selected"]["learning"]["worse"]>0
    assert selection["forecastCheck"]["second"]["scores"]["selected"]["shortError"]>4
    assert page.locator("#incomingTotals tbody tr").nth(3).locator("td").all_text_contents()==["Mean combined shortfall","52.44","51.83","52.52"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill('[data-pair="protect"]',"5")
    page.fill('[data-pair="transfer"]',"5")
    page.fill('[data-pair="secondStock"]',"15")
    assert not page.locator("#incomingResults").count()
    page.fill('[data-pair="delay"]',"0")
    page.fill('[data-pair="linkStart"]',"-1")
    page.fill('[data-pair="transfer"]',"0")
    assert not page.locator("#aidTotals").count()
    page.click("#runPair")
    assert page.locator("#aidTotals tbody tr").first.locator("td").all_text_contents()==["Mean combined packs short","33.10","33.10"]
    page.fill('[data-pair="transfer"]',"5")
    page.fill('[data-pair="shared"]',"101")
    assert page.inner_text("#pairResults")==""
    page.click("#runPair")
    assert "whole number" in page.inner_text("#pairResults")
    page.fill('[data-pair="shared"]',"100")
    page.click("#runPair")
    assert page.locator("#pairTotals tbody tr").first.locator("td").last.inner_text()==page.locator("#pairTotals tbody tr").nth(3).locator("td").last.inner_text()
    page.click("#compareStrategies")
    assert "211 strategies" in page.inner_text("#strategies")
    assert page.locator("#strategyChoice option").count()==11
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#strategyChoice","1")
    page.select_option("#supplyCalendar","2")
    assert page.input_value("#strategyChoice")=="1"
    with page.expect_download() as comparison:
        page.click("#saveReadiness")
    assert json.loads(comparison.value.path().read_text())["pair"]["selected"]["paths"]==256
    assert json.loads(comparison.value.path().read_text())["pair"]["selected"]["aid"]["meanSent"]==0
    sweep=json.loads(comparison.value.path().read_text())["strategies"]
    assert len(sweep["candidates"])==211 and sweep["dominated"]
    page.select_option("#strategyChoice","0")
    assert page.locator("#strategyResult tbody tr").last.locator("td").all_text_contents()==["Mean received","141.5","91.5"]
    page.click("#applyStrategy")
    assert page.inner_text("#pairResults")=="" and page.input_value('[data-pair="shared"]')=="100"
    assert page.input_value('[data-pack="lead"]')=="0"
    assert not page.locator("#strategyChoice").count()
    assert page.locator("#weeklyTotals tbody tr").last.locator("td").nth(2).inner_text()=="0"
    page.fill('[data-pack="lead"]',"20")
    page.click("#compareStrategies")
    for i,short in enumerate([0,10,5,15]):
        page.select_option("#supplyCalendar",str(i))
        assert int(page.locator("#weeklyTotals tbody tr").first.locator("td").nth(3).inner_text())==short
        assert ("closed" in page.inner_text("#weeklyLedger"))==(i in [1,3])
    page.fill('[data-chance="early"]',"101")
    assert page.is_disabled("#saveReadiness") and not page.locator("#supplyRisk").count()
    page.fill('[data-chance="early"]',"0")
    page.fill('[data-chance="normalClosure"]',"5")
    assert page.locator("#supplyRisk tbody tr").first.locator("td").nth(3).inner_text()=="0"
    assert page.locator("#supplyCases tbody tr").count()==2
    page.select_option("#supplyCalendar","0")
    with page.expect_download() as riskdl:
        page.click("#saveReadiness")
    report=json.loads(riskdl.value.path().read_text())
    assert "strategies" not in report
    assert report["base"]["short"]==15 and report["risk"]["base"]["expectedShort"]==.5
    assert [c["weight"] for c in report["risk"]["cases"]]==[9500,500]
    assert report["risk"]["cases"][0]["run"]["base"]["short"]==0
    page.fill('[data-chance="early"]',"30")
    page.fill('[data-pack="lead"]',"1")
    assert page.locator("#weeklyTotals tbody tr").last.locator("td").all_text_contents()==["10","95","0","0","15"]
    assert "begin in week 19" in page.inner_text("#weeklySupply")
    page.fill('[data-pack="moved"]',"11")
    assert page.is_disabled("#saveReadiness") and page.locator("#weeklyLedger").count()==0
    page.fill('[data-pack="moved"]',"0")
    page.fill('[data-pack="outage"]',"-1")
    with page.expect_download() as dl:
        page.click("#saveReadiness")
    record=json.loads(dl.value.path().read_text())
    assert record["base"]["short"]==0 and record["histories"]==80
    assert len(record["buffered"]["rows"])==28
    page.reload()
    page.fill('[data-pack="closureWeeks"]',"3")
    page.fill('[data-pack="groups"]',"4")
    assert page.locator("#supplyRisk tbody tr").last.locator("td").all_text_contents()==["10","19.00%","5.00","30","50.00"]
    assert page.inner_text("#eventTrace summary").startswith("3 closed weeks in view")
    page.click("#eventTrace summary")
    assert page.locator("#eventTrace tbody tr").nth(2).locator("td").all_text_contents()==["24 closed","10","5","5","10"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert page.inner_text("#weeklyLedger").count("closed")==3
    page.click("#compareStrategies")
    page.select_option("#supplyCalendar","0")
    assert not page.locator("#eventTrace").count()
    with page.expect_download() as sustained:
        page.click("#saveReadiness")
    event=json.loads(sustained.value.path().read_text())
    assert event["strategies"]["current"]["expectedShort"]==5
    assert event["risk"]["cases"][-1]["run"]["base"]["short"]==40
    assert event["buffered"]["rows"][24]["advancedIn"]==5
    page.fill('[data-pack="outage"]',"27")
    assert page.inner_text("#weeklyLedger").count("closed")==1
    assert not page.locator("#strategyChoice").count()
    page.fill('[data-pack="groups"]',"9")
    assert page.is_disabled("#saveReadiness")
    page.fill('[data-pack="groups"]',"1")
    page.fill('[data-pack="closureWeeks"]',"0")
    assert page.is_disabled("#saveReadiness")
    page.reload()
    for key,value in dict(stock=25,capacity=25,reserve=5,lead=0,outage=25,closureWeeks=2,groups=4).items():
        page.fill(f'[data-pack="{key}"]',str(value))
    assert page.locator("#responseRisk tbody tr").last.locator("td").all_text_contents()==["Adaptive","19.00%","1.65","0","85.8"]
    page.click("#responseTrace summary")
    assert page.locator("#responseTrace tbody tr").nth(23).locator("td").all_text_contents()==["23","22","5","20","20","0"]
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#supplyCalendar","0")
    assert page.locator("#responseTrace tbody tr").nth(23).locator("td").nth(2).text_content()=="0"
    for key,value in dict(dipStart=23,dipWeeks=2,dip=15).items():
        page.fill(f'[data-pack="{key}"]',str(value))
    page.click("#stockTrace summary")
    assert page.locator("#stockTrace tbody tr").nth(23).locator("td").nth(1).inner_text()=="10"
    assert page.locator("#stockTrace tbody tr").nth(25).locator("td").nth(1).inner_text()=="25"
    page.click("#runDuration")
    assert page.locator("#durationRows tbody tr").last.locator("td").all_text_contents()==["3+","4.75%","25.000","25.000"]
    assert page.locator("#durationTotals tbody tr").last.locator("td").nth(2).inner_text()=="4.025"
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as duration:
        page.click("#saveReadiness")
    assert json.loads(duration.value.path().read_text())["duration"]["rows"][-1]["tail"]
    page.fill("#continuation","100")
    assert page.inner_text("#durationResults")==""
    page.click("#runDuration")
    assert page.locator("#durationRows tbody tr").count()==1
    page.fill('[data-pack="dip"]',"0")
    assert page.inner_text("#durationResults")=="" and page.input_value("#continuation")=="100"
    page.click("#runStress")
    assert "benefit can disappear" in page.inner_text("#stressResults")
    assert page.locator("#stressResults tbody tr").first.locator("td").all_text_contents()==["Shortfall avoided","0","1"]
    page.fill("#loss","0")
    assert page.inner_text("#stressResults")==""
    page.click("#runStress")
    assert "falls throughout" in page.inner_text("#stressResults")
    page.fill("#spread","101")
    page.click("#runStress")
    assert "percentage points" in page.inner_text("#stressResults")
    page.fill("#spread","10")
    page.click("#runStress")
    page.click("#compareResponses")
    assert "11 strategies" in page.inner_text("#responses")
    assert page.locator("#responseChoice option").count()==6
    page.select_option("#responseChoice","5")
    assert page.locator("#responseResult tbody tr").last.locator("td").all_text_contents()==["Mean extra packs with equal shortfall","0.35","0"]
    assert page.locator("#responseResult tbody tr").nth(6).locator("td").nth(1).inner_text()=="7.00%"
    page.click("#compareStrategies")
    page.select_option("#supplyCalendar","3")
    assert page.input_value("#responseChoice")=="5"
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as comparison:
        page.click("#saveReadiness")
    adaptive=json.loads(comparison.value.path().read_text())
    assert adaptive["stress"]["ranges"]["saved"]["low"]["saved"]==.3
    assert len(adaptive["stress"]["rows"])==8
    assert adaptive["risk"]["adaptiveVsFixed"]["less"]==.12
    assert adaptive["adaptive"]["rows"][23]["signalWeek"]==22
    assert adaptive["responses"]["current"]["meanExtraSameShort"]==.35
    assert len(adaptive["responses"]["candidates"])==11 and "strategies" in adaptive
    page.click("#applyResponse")
    assert page.input_value("#loss")=="0" and page.inner_text("#stressResults")==""
    with page.expect_download() as reset:
        page.click("#saveReadiness")
    assert "stress" not in json.loads(reset.value.path().read_text())
    page.click("#runStress")
    assert "unchanged throughout" in page.inner_text("#stressResults")
    assert page.input_value('[data-pack="boost"]')=="0"
    assert page.input_value('[data-pack="reserve"]')=="5"
    assert not page.locator("#responseChoice,#strategyChoice").count()
    page.click("#compareResponses")
    assert page.locator("#responseChoice option").count()==1
    assert page.locator("#responseRisk tbody tr").last.locator("td").nth(2).inner_text()=="2.25"
    page.fill('[data-pack="hold"]',"0")
    assert page.is_disabled("#saveReadiness")
    page.goto(url+"?intake=13&weeks=8&offset=20#readiness")
    print(page.url,page.inner_text("#weeklySupply")[:80])
    assert "104 histories" in page.inner_text("#weeklySupply")
    page.goto(url+"?intake=0&weeks=8&offset=20#readiness")
    assert page.is_disabled("#saveReadiness")
    page.goto(url+"?intake=1&intake=2&weeks=8&offset=20#readiness")
    assert page.is_disabled("#saveReadiness")
    assert not errors,errors
    browser.close()
    print("Weekly supply interface passed")
