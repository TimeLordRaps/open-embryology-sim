import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(Path("pages/allocation_queue.html").resolve().as_uri())
    def rows(name):
        return page.locator("#"+name+" tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    assert not errors,errors
    initial=rows("totals")
    assert initial[2][1:]==["18","0","11","1","32","65","3"],initial
    assert initial[1][1:]==["6","0","19","1","0","0","0"]
    assert initial[3][1:]==["10","0","15","1","32","32","1"]
    assert len(rows("delays"))==32 and all(r[4]=="1" for r in rows("delays"))
    assert any(r[-1]=="Wait limit" for r in rows("days"))
    for cap in range(6):
        page.fill("#limit",str(cap))
        result=rows("totals")[3]
        assert int(result[-1])<=cap
        delays=rows("delays")
        assert len(delays)==int(result[-3])
        assert sum(int(r[4]) for r in delays)==int(result[-2])
        assert all(int(r[3])-int(r[2])==int(r[4]) for r in delays)
    page.fill("#lag","2")
    assert rows("totals")[3][1:]==initial[0][1:]
    assert any(r[-1]=="Late report" for r in rows("days"))
    page.fill("#limit","1")
    assert rows("totals")[2][1:5]==["18","18","22","1"]
    page.fill("#lag","1")
    page.select_option("#mode","shared")
    assert rows("totals")[2][3]=="17"
    page.select_option("#policy","order")
    assert rows("totals")[2][3]=="16"
    page.select_option("#shift","0")
    page.fill("#budget","8")
    page.fill("#capacity","1")
    page.fill("#surge","24")
    page.fill("#demand","12")
    for i in range(4):
        page.select_option("#inspect",index=i)
        days=rows("days")
        assert sum(int(r[4]) for r in days)==144 and days[-1][5]=="0"
        for j in range(10):
            page.select_option("#day",index=j)
            assert sum(r[2]!="—" for r in rows("cases"))==int(days[j][3])
    page.click("#reset")
    assert rows("totals")==initial and not errors,errors
    page.fill("#outage","2")
    page.fill("#staffLoss","1")
    page.fill("#delay","2")
    assert rows("totals")[3][1:4]==["6","0","18"]
    assert rows("totals")[3][-1]=="1"
    assert "0 other requests exceeded" in page.inner_text("#protection")
    assert [r[7] for r in rows("days")[:7]]==["5","4","5","4","0","0","5"]
    page.select_option("#notice","surprise")
    assert rows("days")[3][8]=="1 / 3"
    assert rows("totals")[3][1:4]==["6","2","18"]
    assert rows("totals")[3][-1]=="3"
    assert "4 other requests exceeded" in page.inner_text("#protection")
    assert sum(int(r[4])>1 for r in rows("delays"))==4
    page.fill("#outageDay","1")
    page.fill("#delayDay","7")
    assert rows("days")[0][7]=="0" and rows("days")[6][8]=="1 / 3"
    page.click("#reset")
    assert rows("totals")==initial and not errors,errors
    page.click("#example")
    assert "4 slots" in page.inner_text("#reserveFinding")
    levels=rows("reserves")
    assert len(levels)==13 and levels[3][2]=="2" and levels[4][1:6]==["None","0","1","52","0"]
    assert "0 of 0" in page.inner_text("#backupUsage") and "108" in page.inner_text("#backupUsage")
    page.fill("#backup","4")
    assert "8 of 8" in page.inner_text("#backupUsage") and "52" in page.inner_text("#backupUsage")
    assert "0 other requests exceeded" in page.inner_text("#protection")
    assert rows("totals")[3][2]=="2"
    assert all(r[3]=="0" and r[4]=="4" for r in rows("days")[4:6])
    page.fill("#backup","12")
    assert "16 of 24" in page.inner_text("#backupUsage")
    page.click("#reset")
    assert rows("totals")==initial and len(rows("reserves"))==1 and not errors,errors
    assert page.locator("#backupDetail").is_hidden()
    page.click("#example")
    page.fill("#backup","4")
    page.fill("#activation","1")
    assert "No tested" in page.inner_text("#reserveFinding")
    assert rows("backupDays")[0][1:7]==["4","4","0","0","0","0"]
    assert rows("reserves")[4][6]=="4"
    page.fill("#failureDays","2")
    assert rows("backupDays")[0][-1]=="Offline"
    assert rows("backupDays")[1][1:7]==["4","0","4","0","0","0"]
    assert "8 unavailable" in page.inner_text("#backupUsage")
    page.fill("#activation","0")
    page.fill("#failureStart","2")
    assert "12 slots" in page.inner_text("#reserveFinding")
    page.fill("#staffCap","3")
    assert rows("backupDays")[0][1:7]==["4","0","0","1","3","0"]
    assert "No tested" in page.inner_text("#reserveFinding")
    page.click("#reset")
    assert page.locator("#backupDetail").is_hidden() and not errors,errors
    page.click("#example")
    assert len(rows("transfers"))==4
    assert "26 requests finished earlier" in page.inner_text("#sharing")
    assert "82 with sharing" in page.inner_text("#sharing")
    page.fill("#travel","4")
    assert not rows("transfers")
    page.fill("#travel","1")
    page.fill("#partnerDemand","8")
    assert not rows("transfers")
    page.fill("#partnerDemand","4")
    page.fill("#partnerSurge","8")
    assert not rows("transfers")
    page.fill("#partner","12")
    page.fill("#transferCap","1")
    assert len(rows("transfers"))==2
    assert sum(int(r[4]) for r in rows("partnerDays"))==2
    page.click("#reset")
    assert not rows("transfers") and not errors,errors
    page.click("#networkExample")
    assert rows("networkTotals")[0][1:]==["48","31","0","0"]
    assert rows("networkTotals")[2][1:]==["26","23","6","3"]
    assert len(rows("networkTransfers"))==8
    for k in range(4):
        page.select_option("#networkScenario",index=k)
        transfers=rows("networkTransfers")
        assert sum(int(r[-1])<0 for r in transfers)==int(rows("networkTotals")[k][3])
        assert sum(int(r[5]) for r in rows("networkDays"))==len(transfers)
    page.fill("#eastDemand","12")
    page.fill("#eastSurge","10")
    page.fill("#eastTravel","4")
    page.fill("#east","1")
    assert all(r[1]=="West" for r in rows("networkTransfers"))
    page.fill("#extraTravel","0")
    page.fill("#loss","0")
    assert all(r[1:]==rows("networkTotals")[0][1:] for r in rows("networkTotals"))
    page.click("#reset")
    assert not rows("networkTransfers") and not errors,errors
    page.click("#networkExample")
    assert rows("guardRows")[0][1:]==["8","48","26","6","3"]
    assert rows("guardRows")[1][1:]==["2","14","9","0","0"]
    page.select_option("#routing",index=1)
    for limit in range(6):
        page.fill("#transferLimit",str(limit))
        summary=rows("guardRows")[1]
        assert int(summary[-1])<=limit
        for scenario in range(4):
            page.select_option("#networkScenario",index=scenario)
            transfers=rows("networkTransfers")
            assert len(transfers)==int(summary[1])
            assert all(int(r[-1])>=-limit for r in transfers)
            assert int(rows("networkTotals")[scenario][-1])<=limit
    page.click("#reset")
    assert page.input_value("#transferLimit")=="0" and not errors,errors
    page.click("#searchExample")
    assert rows("guardRows")[1][3]=="13"
    assert rows("guardRows")[2][1:]==["4","25","17","0","0"]
    assert "West 1, East 1" in page.inner_text("#searchStatus")
    for k in range(4):
        page.select_option("#networkScenario",index=k)
        assert all(int(row[-1])>=0 for row in rows("networkTransfers"))
        assert int(rows("networkTotals")[k][1])>=17
    page.select_option("#routing",index=3)
    assert rows("guardRows")[3][1:]==["3","20","13","0","0"]
    assert rows("onlineRows")==[["5","24","2","0","2","1"],["6","28","1","0","1","3"]]
    for k in range(4):
        page.select_option("#networkScenario",index=k)
        assert len(rows("networkTransfers"))==3
        assert int(rows("networkTotals")[k][1])>=13
    page.fill("#outage","4")
    page.fill("#transferCap","4")
    page.fill("#eastTravel","1")
    assert "limited to 16" in page.inner_text("#searchStatus")
    page.click("#reset")
    assert not errors,errors
    page.click("#searchExample")
    page.select_option("#inspect",index=2)
    for field,value in dict(outageDay=1,outage=1,staffLoss=5,demand=8,transferCap=4).items():
        page.fill("#"+field,str(value))
    page.select_option("#routing",index=4)
    page.click("#reset")
    page.click("#staffExample")
    assert page.input_value("#routing")=="Same-day staffing notice"
    assert "Same-day staffing" in page.inner_text("#decisionTitle")
    assert rows("guardRows")[3][1:]==["3","66","60","0","0"],rows("guardRows")
    assert rows("guardRows")[4][1:]==["0","0","0","0","0"]
    assert rows("onlineRows")[0][4]=="0"
    page.select_option("#routing",index=3)
    assert rows("onlineRows")[0][4]=="3"
    page.click("#reset")
    assert not errors,errors
    page.click("#learnExample")
    assert page.input_value("#staffing")=="recent"
    assert [r[1:4] for r in rows("forecastRows")[:4]]==[["4","0","1"],["6","6","2"],["4","0","1"],["4","0","1"]]
    page.select_option("#staffing",value="nominal")
    assert "6 other requests exceeded" in page.inner_text("#protection")
    page.fill("#staffLoss","5")
    assert rows("forecastRows")[2][2]=="5"
    page.click("#reset")
    assert page.input_value("#staffing")=="announced" and not errors,errors
    page.click("#changingExample")
    assert page.is_disabled("#staffLoss")
    assert [r[-1] for r in rows("forecastRows")]==["0","8","16","11","—","—"]
    assert [r[1] for r in rows("shiftRows")]==["5","5","3","4","3"]
    assert rows("forecastRows")[3][1:3]==["8","3"]
    page.select_option("#staffing",value="robust")
    assert page.is_visible("#scenarioPanel") and page.is_hidden("#pointPanel")
    assert rows("forecastRows")[4][1:4]==["5","0","1"]
    assert rows("scenarioRows")[0]==["1","243","0","1","1","1 → 127 · 2 → 18 · 3 → 47 · 4 → 34 · 5 → 17"]
    page.fill("#outage","3")
    assert rows("scenarioRows")[0][1]=="81"
    page.fill("#outage","0")
    page.select_option("#staffing",value="mean")
    page.fill("#loss10","5")
    assert rows("shiftRows")[-1]==["10","3","0","3"]
    page.click("#reset")
    assert page.is_enabled("#staffLoss") and page.is_hidden("#shiftPanel") and not errors,errors
    page.click("#jointExample")
    assert rows("forecastRows")[4][1:3]==["8","1"]
    assert rows("forecastRows")[5][1:3]==["8","0"]
    assert rows("scenarioRows")[0][:5]==["1","756","0","1","1"]
    page.fill("#backup","1")
    assert rows("scenarioRows")[0][4]=="2"
    page.click("#reset")
    assert not errors,errors
    page.click("#recoveryExample")
    assert "6183" in page.inner_text("#recoverySummary")
    assert len(rows("recoveryRows"))==8
    assert all(r[2:4]==["9","0"] for r in rows("recoveryRows"))
    assert [r[1] for r in rows("recoveryCases")]==list("00000404")
    assert rows("recoveryCases")[5][-1]=="1, 2 / 1, 2"
    page.fill("#lag","2")
    assert all(r[2]=="0" for r in rows("recoveryCases"))
    assert all(r[2]=="Not booked" for r in rows("growthPaths"))
    page.fill("#lag","1")
    page.fill("#delayDay","5")
    page.fill("#delay","1")
    assert "Clover 3" in page.inner_text("#growthSummary")
    assert [r[2] for r in rows("growthPaths")]==["Pending"]*4+["Not booked"]*4
    frozen=rows("growthRows")
    assert len(frozen)==9 and all(r[3]=="UNKNOWN" for r in frozen)
    page.select_option("#reviewOffset",value="2")
    assert "available in 4 of 8" in page.inner_text("#growthSummary")
    assert [r[:3] for r in rows("growthRows")]==[r[:3] for r in frozen]
    # Expected means (mm): the page's embedded projections, which src/allocation_queue_report.py
    # takes from node src/allocation_recovery_scores.js; since v0.3.0 these use the INTERGROWTH-21st
    # equations (src/intergrowth_size.js, Papageorghiou et al. 2014 Table 2) instead of the copied
    # Oxford tables, which moved each of these four values down by 0.01 mm from 277.42, 262.38,
    # 269.82 and 292.28 (CHANGELOG 0.3.0, "Copied INTERGROWTH-21st centile tables").
    first=rows("growthRows")[0]
    assert first[:2]==["29","Head Circumference"] and first[2].startswith("277.41") and first[3].startswith("262.37"),first
    page.select_option("#mode",value="shared")
    assert rows("growthRows")[0][3].startswith("269.81"),rows("growthRows")[0]
    assert "Scan week 29" in page.inner_text("#laterSummary")
    updated=rows("laterRows")
    assert len(updated)==12 and updated[0][0]=="33" and updated[0][4].startswith("292.27"),updated[0]
    assert updated[0][3]==rows("growthRows")[3][2]
    page.select_option("#laterDay",value="0")
    assert "next report Pending" in page.inner_text("#laterSummary")
    assert all(r[4]=="UNKNOWN" for r in rows("laterRows"))
    assert [r[:4] for r in rows("laterRows")]==[r[:4] for r in updated]
    page.select_option("#laterLag",value="missing")
    page.select_option("#laterDay",value="6")
    assert "next report Missing" in page.inner_text("#laterSummary")
    assert all(r[4]=="UNKNOWN" for r in rows("laterRows"))
    page.select_option("#laterLag",value="6")
    assert rows("laterRows")==updated
    page.select_option("#laterPath",index=6)
    assert rows("laterRows")==updated[:6]
    page.select_option("#growthCase",index=0)
    assert all(r[3]=="UNKNOWN" for r in rows("growthRows"))
    page.click("#reset")
    assert not errors,errors
    page.select_option("#shift","0")
    assert "349 / 444 → 344 / 444" in page.inner_text("#scoreSummary")
    assert "157 pairs" in page.inner_text("#scoreSummary")
    assert len(rows("scoreRows"))==27
    original=rows("scoreRows")
    page.select_option("#scoreFit","separate")
    separate=rows("scoreRows")
    assert separate!=original
    page.select_option("#shift","5")
    assert rows("scoreRows")==separate
    page.select_option("#scoreFit","shared")
    assert rows("scoreRows")!=separate
    page.click("#reset")
    assert "275 / 444 → 334 / 444" in page.inner_text("#scoreSummary") and not errors,errors
    assert "383 / 480 → 392 / 480" in page.inner_text("#calSummary")
    baseline=rows("scoreRows")
    assert rows("calRows")[0][1:3]==["1.197","128 / 160 → 136 / 160"]
    page.select_option("#calShift","5")
    assert rows("calRows")[2][2]=="125 / 160 → 119 / 160"
    page.select_option("#calShift","-5")
    assert rows("calRows")[1][2]=="124 / 160 → 126 / 160"
    assert rows("scoreRows")==baseline and not errors,errors
    page.select_option("#calShift","0")
    initial=rows("calRows")
    assert [r[3] for r in rows("stressRows")]==["22.25","22.53","22.38","22.34"]
    assert [r[1] for r in rows("adaptiveRows")]==["0","15","30","120"]
    assert rows("adaptiveRows")[0][3]=="Unknown"
    page.select_option("#stressNoise","2")
    assert [r[4] for r in rows("adaptiveRows")]==["238 / 360","284 / 360","292 / 360","287 / 360"]
    assert rows("adaptiveRows")[1][2:4]==["14","3.95"]
    assert rows("adaptiveRows")[1][-1]=="27.98"
    assert [r[1] for r in rows("stressRows")]==["238 / 360","250 / 360","243 / 360","247 / 360"]
    assert rows("calRows")==initial
    page.select_option("#calShift","5")
    assert rows("stressRows")[-1][3]=="29.64"
    page.click("#reset")
    assert rows("stressRows")[0][1]=="288 / 360" and not errors,errors
    page.click("#chargeExample")
    charged=rows("chargedRows")
    assert len(charged)==16
    assert charged[1][2:6]==["0","0","0","0"]
    assert charged[2][1:8]==["15","15","12","47","107","280 / 360","28.21"],charged
    assert charged[7][1:]==["15","5","5","47","47","284 / 360","28.39","1","0"],charged
    assert all(r[-1]=="0" for r in charged[7:])
    page.fill("#limit","0")
    assert all(r[2]=="0" for r in rows("chargedRows")[7:])
    page.fill("#limit","1")
    assert charged[10][1:]==["15","2","2","20","20","277 / 360","28.23","1","0"],charged
    assert rows("onlineLearning")[0]==["1","5","2","5","2","1"]
    page.fill("#outageDay","3")
    page.fill("#outage","3")
    assert rows("chargedRows")[10][-1]=="2"
    page.click("#closureLearningExample")
    assert rows("chargedRows")[13][1:]==["15","2","2","17","17","250 / 360","28.78","1","0"]
    assert rows("protectedLearning")[0][1]=="148"
    assert rows("protectedLearning")[2][1]=="4"
    page.select_option("#protectDays","1")
    assert rows("protectedLearning")[0][1]=="40"
    page.fill("#backup","2")
    assert rows("protectedLearning")[0][1]=="76"
    page.click("#chargeExample")
    assert charged[6][1:4]==["120","50","40"]
    page.fill("#lag","0")
    page.select_option("#inspect",index=0)
    assert rows("chargedRows")[2][6:8]==["284 / 360","27.98"]
    page.fill("#outage","4")
    assert int(rows("chargedRows")[2][2])<15
    page.click("#reset")
    assert not errors,errors
    page.click("#renewExample")
    assert [r[1:3] for r in rows("renewRows")]==[["7","0"],["5","0"],["7","2"]]
    assert [r[4:6] for r in rows("renewRows")]==[["11","2"],["0","0"],["0","0"]]
    selection=rows("selectionRows")
    assert [r[2] for r in selection]==["7","7"]
    assert [r[4:] for r in selection]==[["301 / 360","28.62"],["246 / 360","28.82"]]
    assert [r[1:6] for r in rows("orderRows")]==[["28.335","28.292","17","0","15"],["28.264","28.195","17","0","15"]]
    assert selection[0][1]=="1 · 1 · 0 · 0 · 0 · 0 · 0 · 5"
    assert selection[1][1]=="1 · 1 · 1 · 1 · 1 · 1 · 1 · 0"
    page.fill("#lag","0")
    assert all(r[3:6]==["0","32","0"] for r in rows("orderRows"))
    assert rows("selectionRows")[0][1:]==rows("selectionRows")[1][1:]
    page.fill("#lag","1")
    page.select_option("#demandChange","2")
    assert [r[1] for r in rows("renewRows")]==["4","2","2"]
    page.select_option("#secondLength","0")
    assert all(r[5]=="0" for r in rows("renewRows"))
    page.click("#reset")
    assert not errors,errors
    browser.close()
    print("Mobile browser controls, backlog, report deadline and reset passed")
