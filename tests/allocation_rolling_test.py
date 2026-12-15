import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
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
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    assert page.is_visible("#matched"),(errors,page.inner_text("#progress"))
    page.click("#weekly summary")
    page.click("#sequence summary")
    page.select_option("#releaseMode",value="guarded")
    page.check("#includeTransfers")
    page.check("#combineTransfers")
    page.fill("#errorLimit","100")
    page.click("#latePanel summary")
    assert "Balanced queue accepted" in page.inner_text("#guardResult")
    page.fill("#rollingLimit","3.2")
    assert "Partial balancing accepted" in page.inner_text("#guardResult")
    with page.expect_download() as dl:
        page.click("#save")
    o=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]
    d=o["replayDecision"]
    assert d["rollingLimitMillimetres"]==3.2
    options=o["prefixes"]+o["subsets"]+o["transfers"]+o["shared"]+o["combinations"]
    r=o["rollingSchedules"]
    winner=next(options[i] for i in o["partialOrder"] if options[i]["rollingAudit"]["maximum"]<=3.2)
    print(d,r["fullAudit"],winner["rollingAudit"])
    assert r["fullAudit"]["maximum"]>3.2
    for index in (0,95):
        page.select_option("#pair",value=str(index))
        key=o["outcomes"][index]["queueKey"]
        q=winner["queues"][key]
        for i,run in enumerate(winner["rollingIndices"][key]):
            page.select_option("#pathCase",value=str(i))
            actual=r["runs"][run]
            base=r["runs"][r["original"][key][i]]
            assert actual["follow"]==[[t["gestationalRelease"] for t in row] for row in q["cases"][i]]
            for j in range(3):
                page.select_option("#futureMetric",index=j)
                for k,v in enumerate(actual["visits"]):
                    cells=page.locator("#rollingRows tr").nth(k).locator("td").all_text_contents()
                    m=v["metrics"][j]
                    before=base["visits"][k]["metrics"][j]["both"]
                    assert cells[4:]==[f'{m["both"]:.4f}',", ".join(map(str,m["used"])) or "None",f"{before:.4f}",f'{m["both"]-before:.4f}'],cells
    assert r["stressAudit"]["comparisons"]==22*r["fullAudit"]["comparisons"]
    page.select_option("#rollingScope","all")
    assert "Original queue retained" in page.inner_text("#guardResult")
    assert "13.8658" in page.inner_text("#rollingGuard")
    page.fill("#rollingLimit","10")
    assert "Partial balancing accepted" in page.inner_text("#guardResult")
    candidate=next(options[i] for i in o["partialOrder"] if options[i]["rollingStressAudit"]["maximum"]<=10)
    assert candidate["rollingStressAudit"]["maximum"]>7
    page.select_option("#pair","0")
    page.select_option("#pathCase","1")
    page.select_option("#futureMetric",index=1)
    scenarioRun=r["runs"][candidate["rollingIndices"][o["outcomes"][0]["queueKey"]][1]]
    for name,visits in scenarioRun["scenarios"].items():
        page.select_option("#growthStress",name)
        for k,v in enumerate(visits):
            cells=page.locator("#rollingRows tr").nth(k).locator("td").all_text_contents()
            assert cells[4]==f'{v["metrics"][1]["both"]:.4f}'
    with page.expect_download() as dl:
        page.click("#save")
    decision=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]["replayDecision"]
    assert decision["rollingScope"]=="all" and decision["rollingLimitMillimetres"]==10
    print("All settings",r["stressAudit"],candidate["rollingStressAudit"],decision)
    page.fill("#rollingLimit",str(r["stressAudit"]["maximum"]))
    assert "Balanced queue accepted" in page.inner_text("#guardResult")
    page.select_option("#rollingScope","baseline")
    page.fill("#rollingLimit","-1")
    assert "Original queue retained" in page.inner_text("#guardResult")
    page.fill("#rollingLimit",str(r["fullAudit"]["maximum"]))
    assert "Balanced queue accepted" in page.inner_text("#guardResult")
    page.fill("#rollingLimit","")
    assert "Balanced queue accepted" in page.inner_text("#guardResult")
    page.select_option("#rollingScope","all")
    page.fill("#errorLimit","9.56")
    page.fill("#rollingLimit","8")
    with page.expect_download() as dl:
        page.click("#save")
    chosen=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]["replayDecision"]
    print("Two limits",chosen)
    assert chosen["queueSource"]=="combinations"
    winner,=[c for c in o["combinations"] if c["combined"]==chosen["combined"]]
    assert winner["rollingStressAudit"]["maximum"]<=8
    assert winner["audit"]["maximum"]<=9.56
    from allocation_exhaustive import verify
    verify(o)
    assert not errors,errors
    browser.close()
