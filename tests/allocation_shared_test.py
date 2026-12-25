import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "allocation.html").resolve().as_uri())
    for k,v in dict(credits=20,extra=2,duration=0,scanLag=0,labLag=1).items():
        page.fill("#"+k,str(v))
    page.select_option("#priority","fair")
    page.check("#sharedSearch")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    assert page.is_visible("#matched"),(errors,page.inner_text("#progress"))
    page.click("#weekly summary")
    page.click("#sequence summary")
    page.select_option("#releaseMode",value="guarded")
    page.check("#includeTransfers")
    page.check("#combineTransfers")
    page.fill("#errorLimit","11.222")
    with page.expect_download() as dl:
        page.click("#save")
    o=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]
    d=o["replayDecision"]
    assert d["queueSource"]=="shared",d
    c,=[c for c in o["shared"] if c["shared"]==d["shared"]]
    assert len(c["shared"])==2
    assert c["audit"]["maximum"]<=11.222<o["errorAudit"]["maximum"]
    options=o["prefixes"]+o["subsets"]+o["transfers"]+o["combinations"]
    best=max((x["shares"] for x in options if x["audit"]["maximum"]<=11.222),default=[])
    print("Combined",c["shared"],"worst",c["audit"]["maximum"],"share change",next(((a,b) for a,b in zip(best,c["shares"]) if a!=b),None))
    assert c["shares"]>=best
    singles=[next(x for x in o["transfers"] if x["transfer"]==t) for t in c["shared"]]
    print("Individual maxima",[x["audit"]["maximum"] for x in singles],"floor",best[0],c["shares"][0])
    path=o["paths"][o["outcomes"][0]["paths"][0]]
    followups=path["revisions"][-1]["futures"]["bands"]["stresses"][0]["followups"]
    def errors_by_visit(option):
        source=path["prefixSources"][option["sourceIndex"]]
        return [row["updated"] for row in followups[source][0]]
    joint=errors_by_visit(c)
    print("Joint errors",joint,"single errors",list(map(errors_by_visit,singles)))
    for single in singles:
        assert any(abs(a-b)>1e-8 for a,b in zip(joint,errors_by_visit(single)))
    for option in [c]+singles:
        print("Case counts", [sum(t["gestationalRelease"]<visits[k+1][0]["gestation"] for k,row in enumerate(visits[:-1]) for t in row) for visits in next(iter(option["queues"].values()))["cases"]])
    assert o["sharedEvaluated"]==449
    for option in o["shared"]:
        tickets=[(t["week"],t[p],t[p+"Metric"]) for t in option["shared"] for p in ("from","to")]
        assert len(set(tickets))==4
        assert len({t[1] for t in tickets})<4
        for key,q in option["queues"].items():
            original=o["alternateQueues"][key]
            assert q["initial"]==original["initial"]
            def slots(queue):
                return sorted((t["submitted"],t["processed"],t["release"]) for v in queue["cases"] for row in v for t in row)
            assert slots(q)==slots(original)
    assert c["shared"][0]["from"]==c["shared"][1]["from"]==0
    for index in (0,95):
        page.select_option("#pair",value=str(index))
        outcome=o["outcomes"][index]
        q=c["queues"][outcome["queueKey"]]
        for i,pathIndex in enumerate(outcome["paths"]):
            page.select_option("#pathCase",value=str(i))
            path=o["paths"][pathIndex]
            source=path["prefixSources"][c["sourceIndex"]]
            rows=path["revisions"][-1]["futures"]["bands"]["stresses"][0]["followups"][source]
            for j in range(3):
                page.select_option("#futureMetric",index=j)
                for k,row in enumerate(rows[j]):
                    expected=[v[j]["gestation"] for v in q["cases"][i] if v[j]["gestationalRelease"]<row["week"]]
                    assert row["used"]==expected
                    cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
                    assert cells[2]==f'{row["updated"]:.2f}'
                    assert int(cells[5])==q["cases"][i][k][j]["gestationalRelease"]==row["release"]
    page.uncheck("#includeTransfers")
    assert "Partial balancing applied 2 swaps" not in page.inner_text("#carryNote")
    assert not errors,errors
    browser.close()
