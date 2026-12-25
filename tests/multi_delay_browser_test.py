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
    page.click("#scanDelays summary")
    panel=page.locator("#delayResults")
    page.select_option("#profile","Clover")
    page.fill("#elapsed","50")
    page.fill("#reportDelay","6")
    page.fill("#priorDelayWeeks","16")
    assert "3/28 (10.7%)" in panel.inner_text() and "Held weeks · 18, 24" in panel.inner_text()
    assert page.locator("#workloadRows tr").count()==8
    assert "selected 60.7%" in page.inner_text("#overlap")
    assert page.locator("#calendarRows tr").count()==21
    page.check("#calendarQueue")
    assert "Visits delayed 1" in page.inner_text("#calendarWait")
    page.fill("#reportDelay","0")
    page.fill("#priorDelayWeeks","0")
    page.fill("#elapsed","11")
    def totals():
        return page.locator("#calendarRows tr").first.locator("td").all_text_contents()[-3:-1]
    assert totals()==["0.00","1.00"]
    page.fill("#elapsed","12")
    assert totals()==["0.00","0.00"]
    page.fill("#elapsed","50")
    page.fill("#reportDelay","6")
    page.fill("#priorDelayWeeks","16")
    page.fill("#calendarOffset","21")
    assert page.is_disabled("#saveProjection")
    page.fill("#calendarOffset","2")
    assert page.locator("#calendarRows tr").count()==23
    page.fill("#priorDelayWeeks","0")
    assert "First report" in page.inner_text("#individualRevision")
    options=page.locator("#futureIssue option").all_text_contents()
    for i,label in enumerate(options):
        if i>=2 and options[i-2].split(" at hour")[0]==label.split(" at hour")[0]:
            page.select_option("#futureIssue",index=i)
            break
    assert page.locator("#individualRevisionRows tr").count()==2, (options,page.inner_text("#individualRevision"))
    assert page.locator("#futureChart circle.previousCenter").count()==2
    assert page.locator("#individualRevisionRows tr td:first-child").all_text_contents()==["36","40"]
    assert page.locator("#curveAudit").count()==0
    assert page.locator("#checkCoverage").count()==0
    page.select_option("#historyGenerator","logistic")
    page.select_option("#futureIssue",index=i)
    page.click("#curveAudit summary")
    assert page.locator("#curveRows tr").count()==2
    assert "narrower intervals" in page.inner_text("#curveCounts")
    page.select_option("#historyGenerator","increments")
    page.select_option("#futureSpacing","5")
    page.select_option("#futureIssue",index=i)
    assert "No matching future weeks" in page.inner_text("#individualRevision")
    page.fill("#priorDelayWeeks","16")
    assert page.locator("#futureChart svg").count()==1
    page.select_option("#calendarCorrelation","0")
    cells=page.locator("#jointCalendarRows tr").first.locator("td")
    assert cells.nth(1).inner_text()==cells.nth(2).inner_text()
    page.select_option("#calendarCorrelation","1")
    assert cells.nth(1).inner_text()!=cells.nth(2).inner_text()
    first=page.inner_text("#futureChart")
    page.select_option("#futureIssue",index=1)
    assert page.inner_text("#futureChart")!=first
    page.select_option("#futureSpacing","4")
    page.select_option("#historyGenerator","logistic")
    page.select_option("#historyNoise","5")
    assert "Hypothetical logistic curves" in panel.inner_text()
    page.fill("#calendarPairs","20")
    assert page.locator("#calendarRows tr").count()==42
    print("Without reservations",page.inner_text("#calendarWait"))
    page.fill("#historySeed","-1")
    assert page.is_disabled("#saveProjection")
    page.fill("#historySeed","42")
    assert "40 histories" in page.inner_text("#historySummary")
    page.check("#calendarNetwork")
    print(page.inner_text("#calendarLoad"),page.inner_text("#calendarWait"))
    assert "Visits 160" in page.inner_text("#calendarLoad")
    page.check("#sharedPriorDelay")
    page.select_option("#populationWeek",index=0)
    assert "40 histories" in page.inner_text("#populationCounts")
    assert page.locator("#populationRows").count()==0
    page.click("#runReviews")
    assert "No earlier review" in page.inner_text("#reviewChanges")
    page.select_option("#populationWeek",index=30)
    assert page.inner_text("#reviewChanges")==""
    page.select_option("#populationRho","0")
    assert page.locator("#populationRows tr").count()>0
    for row in page.locator("#populationRows tr").all():
        cells=row.locator("td").all_text_contents()
        assert cells[-1]==cells[-2]
    page.select_option("#populationRho","0.9")
    page.click("#runReviews")
    page.click("#compareSchedules")
    assert page.locator("#scheduleRows tr").count()==9
    page.click("#runCalendarAdaptive")
    assert page.locator("#calendarAdaptiveRows tr").count()==6
    assert page.locator("#correctionRows tr").count()==9
    full=int(page.locator("#correctionRows tr").first.locator("td").nth(2).inner_text())
    page.select_option("#correctionSubset","late")
    assert int(page.locator("#correctionRows tr").first.locator("td").nth(2).inner_text())<full
    assert page.locator("#feedbackRows tr").count()==9
    page.select_option("#feedbackSubset","enough")
    assert page.locator("#feedbackRows tr").first.locator("td").nth(4).inner_text()=="-"
    page.select_option("#feedbackSubset","all")
    assert page.locator("#calendarShiftRows tr").count()==4
    assert page.locator("#pairedShiftRows tr").count()==4
    assert page.locator("#reserveRows tr").count()==8
    page.select_option("#reservePrep","24")
    page.select_option("#reserveDock","1")
    assert page.locator("#inventoryRows tr").count()==16
    page.select_option("#reserveLife","168")
    page.select_option("#reserveExtra","2")
    page.select_option("#reserveInterval","336")
    assert page.locator("#uncertainRows tr").count()==16
    page.select_option("#reservePairChoice","5")
    assert page.input_value("#reserveWeight")=="50"
    page.select_option("#reserveChance","50")
    assert page.input_value("#reservePairChoice")=="5"
    assert "No calibrated threshold" in page.inner_text("#reservePairDetails")
    page.select_option("#reserveForecast","75")
    assert page.locator("#planningRows tr").count()==8
    assert page.input_value("#planningLead")=="168"
    page.select_option("#planningLead","672")
    assert page.locator("#planningRows tr").first.locator("td").count()==8
    assert page.inner_text("#shiftLimit")
    assert page.locator("#horizonRows tr").count()==9
    page.select_option("#horizonSubset","shortOnly")
    for row in page.locator("#horizonRows tr").all():
        cells=row.locator("td").all_text_contents()
        assert cells[2]==cells[3] and cells[4]=="0"
    page.click("#runBiasStudy")
    assert page.locator("#biasRows tr").count()==9
    assert page.locator("#revisionRows tr").count()==30
    assert page.locator("#revisionScores tr").count()==6
    assert page.locator("#revisionScores tr").first.locator("td").all_text_contents()[2:5]==["0","-","-"]
    assert "selected 50.0%" in page.inner_text("#overlap")
    assert "3/14 (21.4%)" in panel.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#checkCoverage")
    chart=page.inner_text("#futureChart")
    page.click("#fitBands")
    assert page.locator("#bandRows tr").count()==2
    assert page.inner_text("#futureChart")==chart
    assert page.locator("#coverageRows tr").count()>=12
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as download:
        page.click("#saveProjection")
    r=json.loads(download.value.path().read_text())
    shifts=[s for b in r["bandStudy"]["bands"] for s in b["afterRelease"]]
    assert len(shifts)==6
    fresh=[s for b in r["bandStudy"]["replication"]["bands"] for s in b["afterRelease"]]
    for x,row in zip(shifts+fresh,page.locator("#contrastRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        pair=x["crossScan"]
        for i,g in enumerate([pair["misses"],pair["noMiss"]],3):
            assert cells[i]==(f"{g['both']+g['lost']} → {g['both']+g['gained']} of {g['total']}" if g["total"] else "-")
        assert int(cells[-1])==pair["excluded"]
    def check_replay(pick):
        def delta(g):
            n=g["gained"]-g["lost"]
            return (("+" if n>0 else "")+str(n)+" of "+str(g["total"])) if g["total"] else "-"
        for a,b,row in zip(shifts,fresh,page.locator("#warningReplayRows tr").all(),strict=True):
            assert row.locator("td").all_text_contents()[2:]==[delta(pick(x)[k]) for k in ("misses","noMiss") for x in (a,b)]
    check_replay(lambda x:x["paired"])
    for key in ["paired","repeated"]:
        page.select_option("#warningSubset",key)
        for x,row in zip(shifts,page.locator("#pairedWarningRows tr").all(),strict=True):
            cells=row.locator("td").all_text_contents()
            m=x[key]["misses"]
            assert cells[2]==(f"{m['both']+m['lost']} → {m['both']+m['gained']} of {m['total']}" if m["total"] else "-")
            assert [int(cells[j]) for j in (3,4,6)]==[m["gained"],m["lost"],x[key]["excluded"]]
    assert page.is_disabled("#warningBlend")
    for rule in [0,1]:
        page.select_option("#warningCutoff",str(rule))
        for weight in [0,25,50,75,100]:
            page.select_option("#warningBlend",str(weight))
            check_replay(lambda x:x["shared"][rule][weight//25]["repeated"])
            for x,row in zip(shifts,page.locator("#pairedWarningRows tr").all(),strict=True):
                cells=row.locator("td").all_text_contents()
                m=x["shared"][rule][weight//25]["repeated"]["misses"]
                assert cells[2]==(f"{m['both']+m['lost']} → {m['both']+m['gained']} of {m['total']}" if m["total"] else "-")
                assert list(map(int,cells[3:5]))==[m["gained"],m["lost"]]
    page.select_option("#warningCutoff","separate")
    assert page.is_disabled("#warningBlend")
    for x,row in zip(shifts,page.locator("#surpriseRows tr").all(),strict=True):
        reports=x["reports"]
        cells=row.locator("td").all_text_contents()
        assert int(cells[2])==sum(r["flagged"] is True for r in reports)
        assert int(cells[3])==sum(r["flagged"] is None for r in reports)
    for s,row in zip(shifts,page.locator("#noiseShiftRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        assert int(cells[1].split()[0])==s["lateNoise"] and int(cells[2])==s["count"]
    for b,row in zip(r["bandStudy"]["bands"],page.locator("#bandRows tr").all(),strict=True):
        cells=row.locator("td").all_text_contents()
        assert int(cells[1])==b["training"] and int(cells[3])==b["evaluation"]["count"]
    for x,row in zip(r["curveCoverage"]["rows"],page.locator("#coverageRows tr").all(),strict=True):
        assert row.locator("td").all_text_contents()[:3]==[str(x["spread"]),x["horizon"],f"{x['inside']} / {x['count']}"]
    assert r["delays"]["shared"] and r["delays"]["priorWeeks"]==16
    assert page.evaluate("""r=>{
      const d=r.delays;
      const replay=surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice);
      const c=r.calendar;
      const bookings=calendarReservations(surgePlan(r.input,access).selected,replay,c.offset);
      const h=r.histories;
      if(h.generator!=="logistic"||h.noise!==5||h.spread!==0)return false;
      const series=measurements.map(m=>calendarHistories(c,m,h.seed,h.spread,h.generator,h.noise));
      const j=r.joint;
      const p=r.population;
      const stock=supplyReplay(surgePlan(r.input,access).selected,r.input.lanes,r.settings);
      return JSON.stringify(warningSupplyReplay(r.adaptiveStudy.shift.comparison,stock.ledger,r.settings.depot,1,24,{life:168,extra:2,interval:336,chance:50,forecast:75}))===JSON.stringify(r.warningSupply)&&
        JSON.stringify(adaptiveCalendarStudy(c,h.spread,h.noise))===JSON.stringify(r.adaptiveStudy)&&
        JSON.stringify(calendarBiasStudy(c,h.spread,h.noise))===JSON.stringify(r.biasStudy)&&
        JSON.stringify(compareCalendarSchedules(c,h.seed,h.spread,h.noise))===JSON.stringify(r.schedules)&&
        JSON.stringify(populationRevisions(c,series,p.now,p.step,p.rho))===JSON.stringify(r.revisions)&&
        p.rho===0.9&&JSON.stringify(calendarPopulation(c,series,p.now,p.step,p.rho))===JSON.stringify(p)&&
        JSON.stringify(jointCalendarIssue(series,j.id,j.issued,r.futures.step,j.rho))===JSON.stringify(j)&&
        JSON.stringify(calibrateGrowthBands(c,h.metric,h.spread,h.noise,r.futures.step,undefined,undefined,[15000,15001,15002]))===JSON.stringify(r.bandStudy)&&
        JSON.stringify(logisticCoverage(h,r.futures.step))===JSON.stringify(r.curveCoverage)&&
        JSON.stringify(scoreLogisticRevisions(h,r.futures))===JSON.stringify(r.revisionScores)&&
        JSON.stringify(calendarFutures(h,r.futures.step))===JSON.stringify(r.futures)&&
        JSON.stringify(calendarHistories(c,r.replay.choice.metric,h.seed,h.spread,h.generator,h.noise))===JSON.stringify(h)&&bookings.length>0&&JSON.stringify(bookings)===JSON.stringify(c.reservations)&&
        JSON.stringify(scanCalendar(c.plans,c.offset,c.hour,c.maxHours,c.hold,c.shared,c.lanes,c.pairsCount,bookings))===JSON.stringify(c)&&
        JSON.stringify(scanWorkload(replay,d))===JSON.stringify(r.workload)&&
        JSON.stringify(reportDelayStudy(replay,d.maxHours,d.priorWeeks,d.shared))===JSON.stringify(d)
    }""",r)
    page.fill("#priorDelayWeeks","17")
    assert page.is_disabled("#saveProjection") and "16 weeks" in panel.inner_text()
    page.fill("#priorDelayWeeks","0")
    assert "0/7 (0.0%)" in panel.inner_text() and not page.is_disabled("#saveProjection")
    page.click("#compareSchedules")
    page.click("#runCalendarAdaptive")
    page.select_option("#reservePairChoice","5")
    page.select_option("#reserveWeight","25")
    page.select_option("#reserveChance","50")
    page.click("#stressReserve")
    assert page.locator("#stressRows tr").count()==30
    assert page.locator("#pairedWeights option:checked").inner_text()=="100% versus 75%"
    page.click("#repeatReserve")
    page.click("#crossReserve")
    page.select_option("#pairedWeights","2")
    assert page.locator("#repeatRows tr").count()==6
    assert page.locator("#historyPairs tr").count()==6
    with page.expect_download() as download:
        page.click("#saveProjection")
    exported=json.loads(download.value.path().read_text(encoding="utf8"))["warningSupply"]["uncertain"]
    assert exported["chance"]==50
    groups=exported["rows"][5]["audit"]["groups"]
    stress=exported["stress"]
    assert [r["start"] for r in stress["repeats"]]==[10000,10100]
    for i,row in enumerate(page.locator("#repeatRows tr").all()):
        assert list(map(int,row.locator("td").all_text_contents()[2:]))==[s["cases"][i]["comparisons"][2]["net"] for s in [stress]+[r["study"] for r in stress["repeats"]]]
    for c,row in zip(stress["cases"],page.locator("#historyPairs tr").all()):
        x=c["comparisons"][2]
        assert row.locator("td").all_text_contents()[2:]==[str(x[k]) for k in ("more","same","less","net")]+[" to ".join(map(str,x["omitOne"]))]
    crossed=stress["crossed"]
    assert len(crossed["cells"])==9 and page.locator("#crossRows tr").count()==18
    for j,row in enumerate(page.locator("#crossRows tr").all()):
        values=[x["cases"][j//3]["served"] for x in crossed["cells"] if x["warning"]==j%3]
        assert list(map(int,row.locator("td").all_text_contents()[3:]))==[v[2]-v[1] for v in values]
    assert stress["index"]==5 and len(stress["cases"])==6
    assert stress["cases"][1]["sensitivity"]==exported["rows"][5]["sensitivity"]
    assert exported["adaptivePercent"]==25
    sweep=exported["rows"][5]["sensitivity"]
    assert len(sweep)==page.locator("#reserveSweep tr").count()==5
    for x,row in zip(sweep,page.locator("#reserveSweep tr").all()):
        cells=row.locator("td").all_text_contents()
        assert ("selected" in cells[0])==(x["adaptivePercent"]==25)
        assert list(map(int,cells[1:4]))==[x["served"],x["served"]-sweep[0]["served"]+x["lost"],x["lost"]]
    strategies=exported["rows"][5]["strategies"]
    assert len(strategies)==page.locator("#reserveStrategies tr").count()==3
    for x,row in zip(strategies,page.locator("#reserveStrategies tr").all()):
        assert row.locator("td").all_text_contents()[:3]==[x["mode"],f"{x['served']} / {x['requests']}",str(x["lost"])]
    assert len(groups)==6
    assert page.locator("#reservePairRows tr").count()==6
    for g,row in zip(groups,page.locator("#reservePairRows tr").all()):
        cells=row.locator("td").all_text_contents()
        assert cells[:3]+cells[5:]==[str(g[k]) for k in ("site","type","requests","both","gained","lost","neither")]
        assert int(cells[2])==sum(map(int,cells[5:]))
    assert not errors,errors
    browser.close()
    print("Independent and shared earlier holds, export and mobile width passed")
