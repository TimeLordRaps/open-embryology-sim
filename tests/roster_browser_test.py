import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,args=["--disable-gpu"])
    page=browser.new_page(viewport={"width":390,"height":844})
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    page.evaluate("""() => {
      const host=document.createElement('div');
      document.body.prepend(host);
      mountRosterComparison(host,sharedPregnancies({step:4,persistence:.5,spread:3,headAbdomen:.8,
        headFemur:.6,residual:.5,noise:3,batch:1,scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},
        offset:0,pairs:4,profiles:'varied',blood:{capacity:1,hold:2},hospital:{capacity:6,backlog:6,other:3,closed:0}}));
    }""")
    page.click("#runRoster")
    with page.expect_download() as saved:
        page.click("#saveRoster")
    data=json.loads(saved.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(compareRoster(sharedPregnancies(r.inputs)))===JSON.stringify(r)",data)
    for offset in range(4):
        page.select_option("#rosterReview",index=offset)
        for m in range(3):
            page.select_option("#rosterMetric",index=m)
            rows=data["frontiers"][offset][m]
            for i,row in enumerate(rows):
                page.select_option("#rosterPlan",index=i)
                k=(offset+m+i)%5
                page.select_option("#rosterNoise",index=k)
                counts=page.locator("#rosterCoverage tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                for cells,c in zip(counts,data["schedules"][i]["cases"],strict=True):
                    stat=c["reviews"][offset]["metrics"][m]
                    trial=stat["stress"][k]
                    assert cells==[c["name"],f'{100*stat["covered"]/c["count"]:.2f}%',f'{100*trial["covered"]/c["count"]:.2f}%',str(trial["lost"]),str(trial["gained"])]
                access=page.locator("#rosterAccess table:not(#accessLimits) tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                for cells,c in zip(access,data["access"]["orders"][i]["cases"],strict=True):
                    r=c["reviews"][offset]
                    assert cells[:2]==[c["name"],str(r["week"])]
                    assert cells[3:]==[str(r["scan"]),f'{r["values"]} of {r["samples"]}',str(r["pending"]),str(r["missing"]),str(c["firstBoth"] or "—"),str(c["firstComplete"] or "—")]
                limits=page.locator("#accessLimits tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                for cells,c in zip(limits,data["access"]["orders"][i]["cases"],strict=True):
                    slots=c["minimumSlots"][offset]
                    assert cells==[c["name"]]+["Unmet" if slots[k] is None else str(slots[k]) for k in ("scan","laboratory","withoutHold")]
                history=page.locator("#rosterHistory")
                assert history.locator("[aria-current=true]").inner_text()==("+"+str(offset) if offset else "Start")
                matrix=history.locator("tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                for cells,case,base in zip(matrix,data["schedules"][i]["cases"],data["schedules"][0]["cases"],strict=True):
                    assert cells[0]==case["name"]
                    for value,now,old in zip(cells[1:],case["reviews"],base["reviews"],strict=True):
                        delta=now["metrics"][m]["width"]-old["metrics"][m]["width"]
                        assert abs(float(value)-delta)<=0.00050000001
                        assert value.startswith("+")== (float(value)>0)
                panel=page.locator("#rosterTradeoffs")
                assert ", ".join(x["name"] for x in rows if not x["dominatedBy"]) in panel.inner_text()
                assert panel.evaluate("e=>e.scrollWidth<=e.clientWidth")
                values=panel.locator("tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                for cells,c in zip(values,row["changes"],strict=True):
                    assert cells==[c["name"],str(c["wait"]),f'{c["width"]:.3f}',str(c["visible"])]
    print("60 schedule views and export replay passed")
    credits=page.locator("#accessBudget input[name=credits]")
    credits.fill("12")
    assert "below current" in page.inner_text("#budgetResult")
    credits.fill("-1")
    assert page.locator("#saveBudget").count()==0
    credits.fill("14")
    assert "Aster 4" in page.inner_text("#budgetCases")
    page.select_option("#budgetPeriod",value="all")
    assert "30 case reviews" in page.inner_text("#budgetResult")
    # The expanded search takes about a second on a fast runner, so a separate
    # Playwright click can land after it finishes and the panel re-renders.
    # Press Cancel from the first progress update, before the next chunk runs.
    page.evaluate("""() => {
      const panel=document.querySelector('#rosterPanel');
      window.rosterCancel=new Promise(resolve => {
        const watch=new MutationObserver(() => {
          const status=panel.querySelector('[role=status]');
          if(status?.textContent.includes('Comparing schedule')){
            watch.disconnect();
            const cancel=[...panel.querySelectorAll('button')].find(b=>b.textContent==='Cancel search');
            const usable=!!cancel&&cancel.checkVisibility()&&!cancel.disabled;
            if(usable)cancel.click();
            resolve({cancelled:usable,found:!!cancel,usable});
          }else if(!panel.querySelector('#expandRoster')){
            watch.disconnect();
            resolve({cancelled:false,found:false,usable:false});
          }
        });
        watch.observe(panel,{subtree:true,childList:true,characterData:true});
      });
    }""")
    page.click("#expandRoster")
    cancel=page.evaluate("() => window.rosterCancel")
    assert cancel["found"], "search finished before its first progress update"
    assert cancel["usable"], "Cancel search was hidden or disabled during the search"
    assert page.locator("#expandRoster").inner_text()=="Search 64 direction patterns"
    # Longer than the whole search takes, so a search that kept running would
    # have replaced the panel by now.
    page.wait_for_timeout(5000)
    assert page.locator("#rosterPlan option").count()==5
    assert page.locator("#saveRoster").inner_text()=="Export five schedules"
    assert page.locator("#rosterPanel [role=status]").count()==0
    page.click("#expandRoster")
    page.get_by_text("Export expanded comparison",exact=True).wait_for(timeout=90000)
    assert page.input_value("#budgetPeriod")=="all"
    assert page.locator("#budgetHistory tbody tr td:last-child").all_text_contents()==["7","7","8","8"]
    with page.expect_download() as saved:
        page.click("#saveBudget")
    fixed=json.loads(saved.value.path().read_text())
    assert fixed["offset"]=="all" and len(fixed["frontier"][fixed["selected"]]["choices"])==64
    page.click("#runAccessStress")
    assert "117 start combinations" in page.inner_text("#accessStress")
    with page.expect_download() as saved:
        page.click("#saveAccessStress")
    stress=json.loads(saved.value.path().read_text())
    assert len(stress["plans"])==64 and all(p["worst"]==28 for p in stress["plans"])
    page.fill("#accessExtra","17")
    assert page.inner_text("#accessStress")==""
    page.click("#runAccessStress")
    assert page.locator("#accessStress > label > select option").count()==64
    credits.fill("16")
    page.fill("#accessExtra","17")
    page.click("#optimizeAccessStress")
    assert "392 of 396" in page.inner_text("#accessStress")
    with page.expect_download() as saved:
        page.click("#saveAccessStress")
    optimized=json.loads(saved.value.path().read_text())
    assert optimized["optimize"] and len(optimized["plans"])==64
    assert all((p["scan"],p["lab"],p["worst"])==(7,2,28) for p in optimized["plans"])
    assert len(optimized["deadline"]["orders"])==65
    assert page.locator("#accessDeadline tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")==[
        ["2","Unmet","—","—","Aster 4"],["1","2","14","0","None"],["0","2","14","0","None"]]
    assert [r["status"] for r in optimized["pricing"]]==["Unmet","Unknown","Unknown"]
    page.fill("#releasePrices [data-hold='1']","-1")
    assert page.is_disabled("#saveAccessStress")
    page.fill("#releasePrices [data-hold='1']","2")
    assert optimized["timing"]["earliest"] is None and optimized["timing"]["possible"]==2
    assert "known prices · week +3" in page.inner_text("#releaseTotals")
    page.fill("#releasePrices [data-hold='0']","2")
    assert "known prices · week +2" in page.inner_text("#releaseTotals")
    assert page.locator("#reviewDeadlines tbody tr").count()==4
    page.fill("#releasePrices [data-hold='0']","3")
    assert page.locator("#releaseTotals table:not(#reviewDeadlines) tbody tr td:last-child").all_text_contents()==["Unmet","Within budget","Over budget"]
    with page.expect_download() as saved:
        page.click("#saveAccessStress")
    priced=json.loads(saved.value.path().read_text())
    assert priced["timing"]["earliest"]==priced["timing"]["possible"]==3
    assert priced["premiums"]=={"1":2,"0":3}
    assert priced["pricing"][2]["shortfall"]==1
    assert page.evaluate("s=>{const r=sharedPregnancies(s.inputs);return JSON.stringify(stressAccess(r,compareRoster(r,s.expanded),s.prices,s))===JSON.stringify(s)}",priced)
    for index in [0,63]:
        page.select_option("#accessStress > label > select",index=index)
        cells=page.locator("#individualStress tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
        assert len(cells)==8 and cells[6][:6]==["Aster 4","32","Unseen","2","45","18"]
        assert cells[3][:6]==["Clover 2","27","28","1","18","0"]
        for row,r in zip(cells,optimized["plans"][index]["individuals"],strict=True):
            assert row[6:]==[str(v) if v is not None else "none" for v in [r["example"]["surge"],r["example"]["pause"]]]
    page.fill("#accessBackup","1")
    assert page.locator("#saveAccessStress").count()==0
    page.click("#optimizeAccessStress")
    assert page.input_value("#releasePrices [data-hold='1']")=="2"
    with page.expect_download() as saved:
        page.click("#saveAccessStress")
    standby=json.loads(saved.value.path().read_text())
    assert standby["backup"]==1 and standby["premiums"]==priced["premiums"]
    assert standby["timing"]["earliest"]==2
    assert all(p["worst"]==29 for p in standby["plans"])
    page.fill("#accessReturn","1")
    assert page.locator("#saveAccessStress").count()==0
    page.click("#optimizeAccessStress")
    page.get_by_text("Trace laboratory returns",exact=True).click()
    page.select_option("#tracePause",label="4")
    with page.expect_download() as saved:
        page.click("#saveAccessStress")
    delayed=json.loads(saved.value.path().read_text())
    assert delayed["returnDelay"]==1 and delayed["plans"][0]["worst"]==28
    trace=next(r for r in delayed["laboratoryRuns"][0]["runs"] if r["pause"]==4)
    cells=page.locator("#returnTrace tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
    assert any(v["standby"] for v in trace["rows"])
    for row,v in zip(cells,trace["rows"],strict=True):
        assert int(row[4])==v["release"]==v["processed"]+2+int(v["standby"])
    page.fill("#accessReturn","0")
    page.fill("#accessBackup","3")
    page.click("#runPaidStandby")
    assert page.inner_text("#paidResults")==""
    page.fill("#standbyPrice","1")
    page.click("#runPaidStandby")
    with page.expect_download() as saved:
        page.click("#paidResults > button")
    paid=json.loads(saved.value.path().read_text())
    assert paid["winners"]==[0]
    assert page.locator("#paidResults > div > table tbody td:last-child").all_text_contents()==["28","27","27","24"]
    assert paid["combined"]["earliest"]==2 and paid["combined"]["possible"]==1
    page.fill("#combinedFees [data-delay='0']","-1")
    assert page.is_disabled("#paidResults > button")
    page.fill("#combinedFees [data-delay='0']","1")
    page.fill("#combinedFees [data-delay='1']","1")
    assert "supplied prices · week +1" in page.inner_text("#combinedTiming")
    with page.expect_download() as saved:
        page.click("#paidResults > button")
    joint=json.loads(saved.value.path().read_text())
    assert joint["combined"]["earliest"]==1
    choice,=joint["combined"]["reviews"][1]["choices"]
    assert [choice[k] for k in ("backup","hold","cost","standbyCost","premium","total")]==[1,0,14,1,1,16]
    assert len(joint["combined"]["reviews"][3]["choices"])==4
    assert page.evaluate("""s=>{
      const r=sharedPregnancies(s.inputs),g=paidStandby(r,compareRoster(r,s.expanded),s.prices,s);
      let x;do{x=g.next()}while(!x.done);
      return JSON.stringify(x.value)===JSON.stringify(s)
    }""",joint)
    assert page.locator("#deadlineOrder option").count()==64
    for i in [0,63]:
        page.select_option("#deadlineOrder",index=i)
        with page.expect_download() as saved:
            page.click("#deadlineReplay > button:has-text('Export deadline replay')")
        replay=json.loads(saved.value.path().read_text())
        assert replay["pass"] and replay["scenarios"]==117
        assert replay["selection"]["order"]==joint["rows"][1]["deadlines"][1]["orders"][i]
        assert page.locator("#deadlineReplay > div > table tbody tr td:nth-child(4)").all_text_contents()==[str(c["margin"]) for c in replay["cases"]]
    page.select_option("#deadlineOrder",label="Alternating forward")
    assert page.locator("#reviewAccess tbody tr").count()==8
    page.click("#jointExchanges summary")
    controls=page.locator("#jointExchanges select")
    save=page.locator("#jointExchanges button:has-text('Export combined schedule')")
    assert save.is_disabled()
    def donor_labels(i):
        return {label.split(" → ")[0]:label for label in controls.nth(i).locator("option").all_text_contents()[1:]}
    common=[label for label in donor_labels(1) if label in donor_labels(2)]
    controls.nth(1).select_option(label=donor_labels(1)[common[0]])
    controls.nth(2).select_option(label=donor_labels(2)[common[0]])
    assert save.is_disabled() and "two exchanges" in page.inner_text("#jointExchanges")
    checks=page.locator("#keepReadings input")
    assert checks.count()==3
    checks.nth(0).check()
    checks.nth(1).check()
    page.click("#findAccess")
    assert page.locator("#applyAccess").count()==0
    with page.expect_download() as rejected:
        page.click("#saveAccessSearch")
    assert json.loads(rejected.value.path().read_text())["result"]["status"]=="INFEASIBLE"
    checks.nth(1).uncheck()
    assert page.locator("#saveAccessSearch").count()==0
    page.click("#findAccess")
    assert save.is_disabled()
    with page.expect_download() as saved:
        page.click("#saveAccessSearch")
    search=json.loads(saved.value.path().read_text())
    assert search["result"]["exhausted"] and search["result"]["feasible"]==1
    assert page.evaluate("""s=>JSON.stringify(preserveAccess(sharedPregnancies(s.replay.inputs),
        s.replay,s.scenario,s.requests,s.result.limit,true,s.result.protectedMetrics))===JSON.stringify(s.result)""",search)
    page.fill("#errorLimit","-1")
    assert page.locator("#testSchedules").is_disabled()
    page.fill("#errorLimit","0")
    page.check("#eachBatch")
    page.check("#robustTrial")
    page.click("#testSchedules")
    with page.expect_download() as saved:
        page.click("#saveTrial")
    trial=json.loads(saved.value.path().read_text())["trial"]
    assert trial["search"]==search["result"] and trial["selected"]==0
    assert trial["constraint"]["maxIncrease"]==0 and trial["constraint"]["within"] is True
    assert "Within limit" in page.inner_text("#limitResult")
    assert trial["constraint"]["rule"]=="each" and "each batch" in page.inner_text("#limitResult")
    assert trial["robust"] and len(trial["scenarios"])==7
    assert page.locator("#regretTable tbody tr").count()==7
    assert trial["reference"]==trial["evaluation"]
    assert page.locator("#trialDifferences tbody tr").count()==3*len(trial["differences"])>0
    assert all(m["change"]==0 for c in trial["differences"] for m in c["metrics"])
    page.fill("#drawBlock","0")
    assert page.locator("#retestTrial").is_disabled()
    page.fill("#drawBlock","1")
    page.click("#retestTrial")
    page.locator("#saveRetest").wait_for(timeout=90000)
    with page.expect_download() as saved:
        page.click("#saveRetest")
    fresh=json.loads(saved.value.path().read_text())
    assert fresh["trial"]==trial and fresh["retest"]["comparison"]["within"]
    assert page.locator("#retestGaps tbody tr").count()==len(fresh["retest"]["gapAudit"]["rows"])==7
    assert fresh["retest"]["gapAudit"]["selectedGap"]==0
    assert page.locator("#growthShifts tbody tr").count()==len(fresh["retest"]["sensitivity"])==6
    assert all(s["comparison"]["within"] for s in fresh["retest"]["sensitivity"])
    assert page.locator("#growthShifts tbody tr td:nth-child(4)").all_text_contents()==[
        f'{s["evaluation"]["worst"]:.5f}' for s in fresh["retest"]["sensitivity"]]
    assert fresh["retest"]["reference"]["rows"][0]["pairs"][0]["metrics"]!=trial["candidates"][0]["training"]["rows"][0]["pairs"][0]["metrics"]
    page.fill("#gapStart","98")
    assert page.locator("#repeatGaps").is_disabled()
    page.fill("#gapCount","2")
    page.fill("#gapStart","1")
    page.click("#repeatGaps")
    with page.expect_download(timeout=60000) as saved:
        page.click("#saveSeries",timeout=60000)
    repeated=json.loads(saved.value.path().read_text())["repeat"]
    assert repeated["summary"]["equal"]==2 and repeated["summary"]["median"]==0
    assert repeated["rows"][0]["scenarios"]==fresh["retest"]["gapAudit"]["rows"]
    assert page.locator("#gapSeries > table tbody tr").count()==2
    assert page.locator("#scenarioInfluence tbody tr").count()==len(repeated["influence"])==7
    assert all(not r["reversals"] and r["meanWithout"]==0 for r in repeated["influence"])
    page.fill("#gapCount","3")
    assert page.locator("#saveSeries").count()==0
    page.click("#freshResult summary")
    assert page.locator("#scannerShifts tbody tr").count()==len(fresh["retest"]["scannerStress"])==35
    assert all(s["within"] and s["access"]==s["selected"] for s in fresh["retest"]["scannerStress"])
    page.select_option("#stressGrowth",index=6)
    page.select_option("#stressCase",index=1)
    assert page.locator("#stressReadings table:not(#stressCoverage) tbody tr").count()==5
    last=fresh["retest"]["scannerStress"][-1]["cases"][1]["metrics"][0]
    assert page.locator("#stressReadings table:not(#stressCoverage) tbody tr:last-child td").first.inner_text()==" → ".join(f"{last[k]:.4f}" for k in ["original","access","selected"])
    cell=page.locator("#stressCoverage tbody tr:last-child td").first.inner_text()
    interval=last["interval"]
    assert interval["paths"]==10000
    assert f'{100*interval["selected"]["covered"]/interval["paths"]:.2f}%' in cell
    assert f'{interval["selected"]["width"]:.2f}' in cell
    page.fill("#fitBlocks","99")
    page.click("#fitWidths")
    assert "98 evaluation blocks" in page.inner_text("#fitResult")
    page.fill("#fitBlocks","2")
    page.fill("#fitPercent","83")
    page.click("#fitWidths")
    page.locator("#saveCalibration").wait_for(timeout=90000)
    with page.expect_download() as saved:
        page.click("#saveCalibration")
    calibration=json.loads(saved.value.path().read_text())["calibration"]
    assert calibration["evaluationBlocks"]==[2,3] and calibration["fitPercent"]==83
    assert page.locator("#bufferedCoverage tbody tr").count()==6
    assert calibration["branch"]==6 and calibration["evaluationBlock"]==2
    assert page.locator("#fitTables tbody tr").count()==15
    assert page.locator("#unknownScanner tbody tr").count()==9
    balanced=calibration["metrics"][0]["comparison"][2]
    assert page.locator("#unknownScanner tbody tr:nth-child(3) td:nth-child(5)").inner_text()==f'{100*balanced["lowestCoverage"]:.2f}%'
    page.select_option("#fitCorrelation",index=5)
    with page.expect_download() as saved:
        page.click("#saveCalibration")
    mismatch=json.loads(saved.value.path().read_text())
    assert mismatch["fitCorrelation"]==1 and mismatch["calibration"]==calibration
    row=calibration["metrics"][0]["evaluation"][0]
    assert page.locator("#fitTables tbody tr td:last-child").first.inner_text()==" → ".join(
        f'{x["score"]:.3f}' for x in [row["initial"],row["shared"],row["individual"][4],row["unknown"]])
    page.select_option("#stressGrowth",index=0)
    assert page.locator("#saveCalibration").count()==0
    page.fill("#drawBlock","2")
    assert page.locator("#saveRetest").count()==0
    page.uncheck("#eachBatch")
    assert page.locator("#saveTrial").count()==0
    page.fill("#errorLimit","0.5")
    assert page.locator("#saveTrial").count()==0
    page.click("#checkEffects")
    with page.expect_download() as saved:
        page.click("#saveEffects")
    effects=json.loads(saved.value.path().read_text())["audit"]
    assert effects["search"]==search["result"]
    assert effects["search"]["protectedMetrics"]==[0]
    assert page.locator("#effectsOutput article").count()==len(effects["cases"])>=2
    assert all(len(c["batches"])==5 for c in effects["cases"])
    page.click("#applyAccess")
    assert page.locator("#saveEffects").count()==0
    assert save.is_enabled()
    with page.expect_download() as repaired:
        save.click()
    repair=json.loads(repaired.value.path().read_text())["plan"]
    assert len(repair["moves"])==2 and all(c["after"]>0 for c in repair["cases"])
    assert repair["releases"]==search["result"]["plan"]["releases"]
    controls.nth(1).select_option(label=donor_labels(1)[common[0]])
    controls.nth(2).select_option(label=donor_labels(2)[common[1]])
    assert save.is_enabled()
    with page.expect_download() as saved:
        save.click()
    combined=json.loads(saved.value.path().read_text())
    assert len(combined["plan"]["moves"])==2
    page.click("#compareJoint")
    with page.expect_download() as saved:
        page.click("#exportJointForecasts")
    growth=json.loads(saved.value.path().read_text())
    assert growth["study"]["plan"]==combined["plan"]
    assert len(growth["study"]["forecasts"])==page.locator("#jointExchanges article").count()>1
    assert page.evaluate("""s=>{
        const report=sharedPregnancies(s.replay.inputs),p=s.study.plan;
        return JSON.stringify(exchangeForecasts(report,s.replay,p.scenario,p.moves))===JSON.stringify(s.study);
    }""",growth)
    page.click("#pinPlan")
    controls.nth(2).select_option(index=0)
    page.click("#comparePlans")
    assert page.locator("#planResults tbody tr").count()==8
    with page.expect_download() as saved:
        page.click("#saveComparison")
    comparison=json.loads(saved.value.path().read_text())
    assert comparison["comparison"]["pinned"]==combined["plan"]
    assert len(comparison["comparison"]["current"]["moves"])==1
    assert page.evaluate("""s=>{
        const c=s.comparison;
        return JSON.stringify(compareExchanges(sharedPregnancies(s.replay.inputs),s.replay,c.pinned.scenario,c.pinned.moves,c.current.moves))===JSON.stringify(c);
    }""",comparison)
    page.click("#pinPlan")
    assert page.locator("#saveComparison").count()==0
    assert page.locator("#exportJointForecasts").count()==0
    assert page.evaluate("""s=>{
        const report=sharedPregnancies(s.replay.inputs);
        return JSON.stringify(jointExchanges(report,s.replay,s.plan.scenario,s.plan.moves))===JSON.stringify(s.plan);
    }""",combined)
    page.click("#reviewAccess [data-review='1']")
    assert page.locator("#forecastPerson").evaluate("e=>e.selectedIndex")==1
    assert page.locator("#forecastPerson option:checked").inner_text() in page.inner_text("#forecastDetail")
    page.click("#reviewAccess [data-review='0']")
    assert "Available scan readings 3 → 2" in page.inner_text("#forecastDetail")
    with page.expect_download() as saved:
        page.click("#forecastDetail button:has-text('Export growth comparison')")
    forecast=json.loads(saved.value.path().read_text())
    assert forecast["scenario"]=={"person":0,"surge":0,"pause":0}
    assert forecast["paths"]==2000 and len(forecast["interrupted"]["metrics"])==3
    assert page.locator("#readingDates tbody tr").count()==6
    assert page.locator("#restoreEffects tbody tr").count()==1
    lost=forecast["timeline"][2]
    assert lost["change"]=="Lost" and lost["after"] is None
    assert lost["metric"] in page.inner_text("#restoreEffects tbody th")
    assert lost["restored"]==forecast["ordinary"]["metrics"]
    page.click(".slotExchange summary")
    with page.expect_download() as saved:
        page.click("#saveSwaps")
    exchanges=json.loads(saved.value.path().read_text())
    assert exchanges["forecast"]==forecast
    assert page.locator(".slotExchange tbody tr").count()==len(exchanges["swaps"][0]["options"])==8
    assert page.evaluate("""s=>{
        const report=sharedPregnancies(s.inputs),data=compareRoster(report,s.expanded);
        const g=paidStandby(report,data,s.prices,s.settings);
        let x;do{x=g.next()}while(!x.done);
        return JSON.stringify(deadlineForecast(report,replayDeadline(report,data,x.value,s.selection),s.scenario))===JSON.stringify(s);
    }""",forecast)
    page.select_option("#forecastPerson",index=1)
    assert page.inner_text("#forecastDetail")==""
    page.select_option("#labLag",value="1")
    assert "requirement missed" in page.inner_text("#deadlineReplay")
    assert page.locator("#deadlineReplay > div > table tbody tr").nth(6).locator("td").all_text_contents()[-3:]==["0","18","0"]
    page.select_option("#scanLag",value="1")
    with page.expect_download() as saved:
        page.click("#deadlineReplay > button:has-text('Export deadline replay')")
    delayed=json.loads(saved.value.path().read_text())
    assert not delayed["pass"] and delayed["selection"]["scanLag"]==delayed["selection"]["labLag"]==1
    assert all(sum(c["late"].values())==c["misses"] for c in delayed["cases"])
    page.select_option("#scanLag",value="0")
    page.select_option("#labLag",value="0")
    page.select_option("#deadlinePlan",index=1)
    assert "All deadlines met" in page.inner_text("#deadlineReplay")
    page.select_option("#planScanLag",value="1")
    page.select_option("#planLabLag",value="1")
    assert page.inner_text("#paidResults")==""
    page.click("#runPaidStandby")
    page.locator("#deadlineReplay > button:has-text('Export deadline replay')").wait_for()
    assert "supplied prices · week +2" in page.inner_text("#combinedTiming")
    assert page.input_value("#scanLag")==page.input_value("#labLag")=="1"
    assert "All deadlines met" in page.inner_text("#deadlineReplay")
    with page.expect_download() as saved:
        page.click("#deadlineReplay > button:has-text('Export deadline replay')")
    adjusted=json.loads(saved.value.path().read_text())
    assert adjusted["settings"]["scanLag"]==adjusted["settings"]["labLag"]==1
    assert adjusted["selection"]["offset"]==2 and adjusted["plan"]["total"]==16
    page.select_option("#planScanLag",value="0")
    page.select_option("#planLabLag",value="0")
    page.fill("#accessActivation","1")
    page.click("#runPaidStandby")
    with page.expect_download() as saved:
        page.click("#paidResults > button")
    activated=json.loads(saved.value.path().read_text())
    assert activated["activation"]==1 and activated["combined"]["earliest"]==2
    assert [r["worst"] for r in activated["rows"]]==[28,26,26,23]
    page.fill("#accessActivation","0")
    page.fill("#standbyPrice","0")
    assert page.inner_text("#paidResults")==""
    page.click("#runPaidStandby")
    page.locator("#paidResults > button").wait_for()
    assert "counts · 2, 3" in page.inner_text("#paidResults")
    page.fill("#accessActivation","1")
    assert page.locator("#saveAccessStress").count()==0
    page.click("#optimizeAccessStress")
    page.get_by_text("Trace laboratory returns",exact=True).click()
    page.select_option("#tracePause",label="4")
    weeks=page.locator("#serviceWeeks tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
    assert weeks[-4]==["4","Activating","0","0","3"]
    assert weeks[-3][1]=="Standby" and weeks[-2][1]=="Local"
    page.fill("#accessActivation","0")
    page.fill("#accessBackup","17")
    page.click("#runAccessStress")
    assert page.locator("#saveAccessStress").count()==0
    credits.fill("14")
    page.select_option("#budgetPeriod",value="single")
    assert credits.input_value()=="14"
    with page.expect_download() as saved:
        page.click("#saveBudget")
    budget=json.loads(saved.value.path().read_text())
    assert budget["offset"]==3 and budget["expanded"]
    assert budget["frontier"][budget["selected"]]["count"]==8
    assert page.locator("#budgetChoice option").count()==66
    assert page.locator("#rosterPlan option").count()==66
    assert page.input_value("#rosterNoise")=="1"
    assert page.input_value("#rosterMetric")=="Femur Length"
    assert page.locator("#rosterReview").evaluate("e=>e.selectedIndex")==3
    with page.expect_download() as saved:
        page.click("#saveRoster")
    expanded=json.loads(saved.value.path().read_text())
    assert expanded["expanded"]
    assert page.evaluate("r=>JSON.stringify(compareRoster(sharedPregnancies(r.inputs),r.expanded))===JSON.stringify(r)",expanded)
    assert page.locator("#rosterCompare").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.select_option("#rosterMetric",index=0)
    winners=[r["name"] for r in expanded["frontiers"][0][0] if not r["dominatedBy"]]
    assert len(winners)==6
    for name in winners:
        page.select_option("#rosterPlan",label=name)
        assert "3 of 8 cases have a wider range at least once. Cases with repeated widening relative to baseline · 1." in page.inner_text("#rosterHistory")
    page.select_option("#pairRate",index=0)
    page.select_option("#pairPerson",index=1)
    assert page.locator("#rosterCompare #runPair").count()==0
    page.click("#runRosterReplay")
    with page.expect_download() as saved:
        page.locator("#pairResult button").first.click()
    pair=json.loads(saved.value.path().read_text())
    assert pair["name"]==expanded["schedules"][0]["cases"][1]["name"]
    assert pair["schedule"]==winners[-1] and pair["options"]["persistence"]==-0.8
    assert len(pair["paths"])==2000
    for key,field in [("baseline","baseline"),("selected","trial")]:
        assert pair["summary"][key]==sum(v[field]["low"]<=v["outcome"]<=v[field]["high"] for v in pair["paths"])
        scores=pair["summary"]["intervals"][key]
        width=sum(v[field]["high"]-v[field]["low"] for v in pair["paths"])/2000
        penalty=sum(10*abs(v["outcome"]-min(v[field]["high"],max(v[field]["low"],v["outcome"]))) for v in pair["paths"])/2000
        for name,value in zip(["width","penalty","score"],[width,penalty,width+penalty]):
            assert abs(scores[name]-value)<1e-9
        cells=page.locator("#pairScores tbody tr").nth(int(field=="trial")).locator("td").all_text_contents()
        assert cells==[f"{x:.3f}" for x in [width,penalty,width+penalty]]
    page.click("#runRosterSweep")
    page.get_by_text("Cancel comparison",exact=False).click()
    assert page.inner_text("#sweepOutput")==""
    page.click("#runRosterSweep")
    # The 30 settings take tens of seconds on a busy runner, like the other long searches here.
    page.locator("#saveRosterSweep").wait_for(timeout=90000)
    with page.expect_download() as saved:
        page.click("#saveRosterSweep")
    sweep=json.loads(saved.value.path().read_text())
    assert len(sweep["rows"])==30
    assert sweep["rows"][4]["summary"]==pair["summary"]
    assert page.locator("#sweepOutput [data-setting]").count()==30
    page.click('[data-setting="26"]')
    with page.expect_download() as saved:
        page.locator("#pairResult button").first.click()
    chosen=json.loads(saved.value.path().read_text())
    assert chosen["summary"]==sweep["rows"][26]["summary"]
    assert chosen["options"]["visit"]==1 and chosen["options"]["correlation"]==0.25
    page.click("#repeatRoster")
    with page.expect_download() as saved:
        page.click("#saveRepeats")
    batches=json.loads(saved.value.path().read_text())
    assert batches["rows"][0]["summary"]==chosen["summary"]
    assert page.locator("#batchComparison tbody tr").count()==5
    with page.expect_download() as saved:
        page.click('#batchComparison [data-batch="5"]')
    fifth=json.loads(saved.value.path().read_text())
    assert fifth["options"]["batch"]==5 and fifth["summary"]==batches["rows"][4]["summary"]
    assert fifth["paths"][0]["outcome"]!=chosen["paths"][0]["outcome"]
    for key in ["baselineDates","selectedDates","review","after"]:
        assert fifth[key]==chosen[key]
    page.click("#runRosterImpact")
    with page.expect_download() as saved:
        page.click("#saveRosterImpact")
    impact=json.loads(saved.value.path().read_text())
    assert len(impact["rows"])==8 and impact["rows"][1]["summary"]==chosen["summary"]
    assert sum(r["waitChange"] for r in impact["rows"])==0
    assert page.locator("#impactOutput [data-person]").count()==8
    page.click('[data-person="5"]')
    with page.expect_download() as saved:
        page.locator("#pairResult button").first.click()
    assert json.loads(saved.value.path().read_text())["summary"]==impact["rows"][5]["summary"]
    page.select_option("#pairVisit",index=0)
    assert page.inner_text("#pairResult")==""
    print("Expanded selection, individual histories and export replay passed")
    browser.close()
