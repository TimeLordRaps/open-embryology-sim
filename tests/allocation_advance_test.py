import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "allocation.html").resolve().as_uri())
    for k,v in dict(credits=12,extra=3,duration=4,scanLag=3).items():
        page.fill("#"+k,str(v))
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    assert page.is_visible("#weakest"),(errors,page.inner_text("#progress"))
    assert not page.is_visible("#limit")
    assert page.locator("#cases article").count()==8
    page.click("#rankTitle")
    assert page.locator("#rankBody tr").count()==6
    assert page.locator("#rankBody button").count()==0
    with page.expect_download() as dl:
        page.click("#save")
    result=json.loads(dl.value.path().read_text())
    assert result["capPercent"] is None and result["results"][0]["moves"]==[]
    assert result["selection"]["order"]=="Alternating forward"
    assert result["selectedBoth"]==7
    for i,plan in enumerate(result["budgetSearch"]["ranking"]):
        score=plan["followup"]
        assert page.locator("#rankBody tr").nth(i).locator("td").nth(8).inner_text()==f'{score["minimum"]}/48'
    assert page.is_visible("#matched")
    top=result["budgetSearch"]["ranking"][0]
    for i,row in enumerate([top,result["budgetSearch"]["observed"],top["informed"]]):
        assert page.locator("#pairRows tr").nth(i).locator("td").all_text_contents()[1:]==list(map(str,[row["both"],len(row["always"]),row["readings"],row["totalAccess"]]))
    page.click("#weekly summary")
    assert page.locator("#pair option").count()==96
    page.select_option("#pair",value="95")
    assert page.locator("#weekRows tr").count()==8
    outcome=result["budgetSearch"]["observed"]["outcomes"][95]
    assert "Weekly "+str(outcome["both"]) in page.inner_text("#weeklyStatus")
    assert page.locator("#weekRows tr").last.locator("td").last.inner_text()==str(outcome["weeks"][-1]["remaining"])
    paths=result["budgetSearch"]["observed"]["paths"]
    for i in [0,7]:
        page.select_option("#pathCase",value=str(i))
        path=paths[outcome["paths"][i]]
        for week in [0,3,4,5,6,7]:
            page.select_option("#pathWeek",value=str(week))
            visible=sum(w is not None and w<=week for w in path["releases"])
            assert f"{visible} released" in page.inner_text("#pathStatus")
            latest=next((r for r in reversed(path["revisions"]) if r["week"]<=week),None)
            assert page.is_visible("#futures")==bool(latest)
            if latest:
                assert page.locator("#futureChart polyline").count()==13
                assert page.locator("#futureRows tr").count()==len(latest["futures"]["visits"])
                page.select_option("#futureMetric",index=2)
                expected=latest["futures"]["visits"][0]["metrics"][2]["median"]
                assert page.locator("#futureRows tr").first.locator("td").nth(2).inner_text()==f"{expected:.2f}"
            cells=page.locator("#pathRows tr").first.locator("td").all_text_contents()
            assert cells[3]==(f'{latest["forecast"][0]["mean"]:.2f}' if latest else "—")
            for j in [0,3]:
                w=path["releases"][j]
                assert (cells[1+j//3]!="—")== (w is not None and w<=week)
    for mode in ["pathBand","jointBand","perVisit"]:
        page.select_option("#bandMode",value=mode)
        check=latest["futures"]["bands"]["coverage"]
        assert f'{check[mode]["all"]} of {check["count"]}' in page.inner_text("#bandCheck")
        metric=latest["futures"]["visits"][0]["metrics"][2]
        low=metric["p10"] if mode=="perVisit" else metric[mode][0]
        assert page.locator("#futureRows tr").first.locator("td").nth(1).inner_text()==f"{low:.2f}"
    page.select_option("#bandMode",value="jointBand")
    band=page.locator("#futureChart polygon").get_attribute("points")
    original=page.locator("#futureChart polyline").first.get_attribute("points")
    for s in latest["futures"]["bands"]["stresses"]:
        page.select_option("#growthStress",value=s["id"])
        assert page.locator("#futureChart polygon").get_attribute("points")==band
        check=s["coverage"]
        assert f'{check["jointBand"]["all"]} of {check["count"]}' in page.inner_text("#bandCheck")
        assert page.locator("#futureRows tr").first.locator("td").last.inner_text()==str(check["firstExit"]["jointBand"][0])
    assert page.locator("#futureChart polyline").first.get_attribute("points")!=original
    page.select_option("#growthStress",value="combined")
    page.select_option("#bandMode",value="robustBand")
    bands=latest["futures"]["bands"]
    assert page.is_visible("#widthCost")
    assert f'{(bands["robust"]["widthRatio"]-1)*100:.1f}%' in page.inner_text("#widthCost")
    held=bands["withheld"]["coverage"]
    assert f'{held["robustBand"]["all"]} of {held["count"]}' in page.inner_text("#bandCheck")
    assert page.locator("#futureChart polygon").get_attribute("points")!=band
    page.select_option("#bandMode",value="pairBand")
    interactions=bands["interactions"]
    assert f'{(interactions["widthRatio"]-1)*100:.1f}%' in page.inner_text("#widthCost")
    assert page.locator("#growthStress option").count()==22
    for s in interactions["pairs"]+interactions["excluded"]:
        page.select_option("#growthStress",value=s["id"])
        check=s["coverage"]
        assert f'{check["pairBand"]["all"]} of {check["count"]}' in page.inner_text("#bandCheck")
    assert not errors,errors
    page.select_option("#bandMode",value="gridBand")
    grid=bands["grid"]
    assert f'{(grid["widthRatio"]-1)*100:.1f}%' in page.inner_text("#widthCost")
    bounds=page.locator("#futureChart polygon").get_attribute("points")
    page.click("#sequence summary")
    for s in grid["switches"]:
        page.select_option("#growthStress",value=s["id"])
        assert page.locator("#futureChart polygon").get_attribute("points")==bounds
        assert str(s["switchAfterWeek"]) in page.inner_text("#switchInfo")
        rows=s["updates"][2]
        assert page.locator("#updateRows tr").count()==len(rows)
        assert page.locator("#updateRows tr").last.locator("td").nth(2).inner_text()==f'{rows[-1]["updated"]:.2f}'
        assert page.locator("#updateRows tr").last.locator("td").nth(3).inner_text().startswith(str(rows[-1]["flags"])+" ")
        check=s["coverage"]
        assert f'{check["gridBand"]["all"]} of {check["count"]}' in page.inner_text("#bandCheck")
    page.select_option("#growthStress",value="baseline")
    assert not page.is_visible("#switchInfo")
    f=latest["futures"]
    assert f["sequential"]["scanLag"]==3
    for mode in ["delayed","missing","reordered","queued"]:
        page.select_option("#releaseMode",value=mode)
        rows=f["bands"]["stresses"][0]["followups"][mode][2]
        for k,r in enumerate(rows):
            cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
            assert cells[2]==f'{r["updated"]:.2f}'
            assert cells[5]==("Missing" if r["release"] is None else str(r["release"]))
            assert cells[6]==(", ".join(map(str,r["used"])) or "None")
            if r["release"] is None:
                assert cells[3]=="Unavailable" and "Missing" in cells[4]
    queue=result["budgetSearch"]["observed"]["queues"][outcome["queueKey"]]
    assert page.is_visible("#queuePanel")
    assert str(queue["carry"])+" jobs" in page.inner_text("#carryNote")
    for k,row in enumerate(queue["cases"][7]):
        job=row[2]
        assert rows[k]["release"]==job["gestationalRelease"]
        assert page.locator("#queueRows tr").nth(k).locator("td").nth(3).inner_text()==str(job["processed"]-job["submitted"])
    page.select_option("#releaseMode",value="immediate")
    assert not page.is_visible("#queuePanel")
    print(page.inner_text("#weakest"),page.inner_text("#differences"))
    page.click("#reset")
    assert page.is_visible("#limit") and not page.is_visible("#weakest") and not page.is_visible("#matched")
    for k,v in dict(credits=20,extra=0,duration=0,scanLag=0,labLag=1).items():
        page.fill("#"+k,str(v))
    page.select_option("#priority","cost")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    if not page.is_visible("#policies"):
        page.click("#rankTitle")
    assert page.is_visible("#policies"),errors
    rows=page.locator("#policyRows tr")
    assert rows.count()==4
    for i,values in enumerate([["19","43","27/48"],["19","43","27/48"],["11","23","0/48"]]):
        cells=rows.nth(i).locator("td").all_text_contents()
        assert cells[1:4]==values,cells
        assert ("(selected)" in cells[0])==(i==2)
    with page.expect_download() as dl:
        page.click("#save")
    result=json.loads(dl.value.path().read_text())
    search=result["budgetSearch"]
    assert search["priority"]=="cost"
    for week in (0,7):
        page.select_option("#caseSurge",str(week))
        starts=[next(s for s in a["caseStarts"] if s["surge"]==week) for a in search["alternatives"]]
        cells=page.locator("#caseAccess tr")
        assert cells.count()==8
        gains=[]
        for i,base in enumerate(starts[2]["cases"]):
            expected=[base["name"]]
            for j,start in enumerate(starts):
                case=start["cases"][i]
                assert case["name"]==base["name"]
                n=sum(r["release"]<r["next"] for r in case["reports"])
                delta=n-base["timely"]
                if j==0:
                    gains.append(delta)
                expected.append(f'{n}/{len(case["reports"])}'+("" if j==2 else f' ({delta:+d})' if delta else " (0)"))
            assert cells.nth(i).locator("td").all_text_contents()==expected
        assert sum(gains)==27
        print(week,gains)
    assert all(a["both"]==len(a["always"])==8 for a in search["alternatives"])
    assert result["plan"]==search["ranking"][0]["plan"]==search["alternatives"][2]["plan"]
    assert result["plan"]["scan"]==4 and result["plan"]["total"]==11
    assert all(q["capacity"]==4 for q in search["observed"]["queues"].values())
    page.select_option("#priority","followup")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    if not page.is_visible("#policies"):
        page.click("#rankTitle")
    page.select_option("#caseSurge","7")
    for i,gain in enumerate(gains):
        values=page.locator("#caseAccess tr").nth(i).locator("td").all_text_contents()
        eligible=len(starts[2]["cases"][i]["reports"])
        assert values[2:4]==[f"{gain}/{eligible}",f"0/{eligible} ({-gain})"],values
        print(values[0],values[2])
    with page.expect_download() as dl:
        page.click("#save")
    ordinary=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]
    page.select_option("#priority","fair")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    with page.expect_download() as dl:
        page.click("#save")
    balanced=json.loads(dl.value.path().read_text())["budgetSearch"]
    assert balanced["priority"]=="fair"
    fair=balanced["alternatives"][3]
    assert fair["plan"]==balanced["ranking"][0]["plan"]==search["alternatives"][1]["plan"]
    assert fair["floor"]["timely"]*2==fair["floor"]["eligible"]
    for q in balanced["observed"]["queues"].values():
        assert q["balance"] and q["swaps"]
        counts=[sum(t["gestationalRelease"]<visit[0]["gestation"] for previous,visit in zip(visits,visits[1:]) for t in previous) for visits in q["cases"]]
        assert counts==[5,3,4,3,3,2,2,5],counts
    if not page.is_visible("#pair"):
        page.click("#weekly summary")
    page.select_option("#pair",value="0")
    if not page.is_visible("#releaseMode"):
        page.click("#sequence summary")
    page.select_option("#releaseMode",value="queued")
    page.select_option("#growthStress",value="baseline")
    def latest_for(obs,i):
        path=obs["paths"][obs["outcomes"][0]["paths"][i]]
        return path["revisions"][-1]["futures"]["bands"]["stresses"][0]["followups"]
    deltas=[]
    for i in range(8):
        page.select_option("#pathCase",value=str(i))
        a=latest_for(ordinary,i)
        b=latest_for(balanced["observed"],i)
        for j in range(3):
            page.select_option("#futureMetric",index=j)
            for k,(first,second) in enumerate(zip(a["queued"][j],b["queued"][j])):
                assert first["updated"]==b["paired"][j][k]["updated"]
                assert second["updated"]==a["paired"][j][k]["updated"]
                delta=second["updated"]-first["updated"]
                cells=page.locator("#pairedRows tr").nth(k).locator("td").all_text_contents()
                assert cells==[str(first["week"]),f'{first["updated"]:.3f}',f'{second["updated"]:.3f}',f"{delta:+.3f}" if delta>0 else f"{delta:.3f}"],cells
                if delta:
                    deltas.append((i,j,first["week"],first["updated"],second["updated"]))
    print("Changed errors",deltas)
    assert deltas
    audit=balanced["observed"]["errorAudit"]
    print("Error audit",audit)
    assert audit==ordinary["errorAudit"]
    assert audit["maximum"]>=max(y-x for _,_,_,x,y in deltas)
    page.select_option("#pathCase",value="0")
    page.select_option("#futureMetric",index=1)
    page.select_option("#releaseMode",value="guarded")
    for limit,accepted in [("0",False),(str(audit["maximum"]),True),("",False),("-1",False),("100",True)]:
        page.fill("#errorLimit",limit)
        note=page.inner_text("#guardResult")
        assert ("Balanced queue accepted" in note)==accepted,note
        expected=latest_for(balanced["observed"] if accepted else ordinary,0)
        for k,row in enumerate(expected["queued"][1]):
            cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
            assert cells[2]==f'{row["updated"]:.2f}' and cells[5]==str(row["release"]),cells
    with page.expect_download() as dl:
        page.click("#save")
    decision=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]["replayDecision"]
    assert decision==dict(limitMillimetres=100,balance=True,queueSource="queues")
    obs=balanced["observed"]
    prefix,=obs["prefixes"]
    assert prefix["cap"]==1 and prefix["audit"]["maximum"]<17<audit["maximum"]
    assert prefix["audit"]==ordinary["prefixes"][0]["audit"]
    page.fill("#errorLimit","17")
    assert "Partial balancing accepted" in page.inner_text("#guardResult")
    outcome=obs["outcomes"][0]
    key=outcome["queueKey"]
    q=prefix["queues"][key]
    assert q["swaps"]==obs["queues"][key]["swaps"][:1]
    for i in range(8):
        page.select_option("#pathCase",value=str(i))
        path=obs["paths"][outcome["paths"][i]]
        for j in range(3):
            page.select_option("#futureMetric",index=j)
            rows=latest_for(obs,i)[path["prefixSources"][0]][j]
            for k,row in enumerate(rows):
                job=q["cases"][i][k][j]
                assert row["release"]==job["gestationalRelease"]
                assert row["used"]==[v[j]["gestation"] for v in q["cases"][i] if v[j]["gestationalRelease"]<row["week"]]
                cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
                assert cells[2]==f'{row["updated"]:.2f}' and cells[5]==str(row["release"])
    with page.expect_download() as dl:
        page.click("#save")
    decision=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]["replayDecision"]
    assert decision==dict(limitMillimetres=17,balance="partial",queueSource="prefixes",cap=1)
    print("Partial queue accepted",prefix["audit"])
    assert not errors,errors
    browser.close()
