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
    for k,v in dict(credits=22,extra=0,duration=0,scanLag=1,labLag=1).items():
        page.fill("#"+k,str(v))
    page.select_option("#priority","fair")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    assert page.is_visible("#matched"),(errors,page.inner_text("#progress"))
    page.click("#weekly summary")
    page.click("#sequence summary")
    page.select_option("#releaseMode",value="guarded")
    page.fill("#errorLimit","1.4")
    assert "Swap positions: 2." in page.inner_text("#guardResult")
    page.click("#guardPanel summary")
    assert page.locator("#subsetRows tr").count()==30
    assert page.locator("#subsetRows tr").filter(has_text="Selected").locator("td").first.inner_text()=="2"
    with page.expect_download() as dl:
        page.click("#save")
    o=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]
    assert o["replayDecision"]==dict(limitMillimetres=1.4,balance="partial",queueSource="subsets",positions=[2])
    options=o["prefixes"]+o["subsets"]
    selected,=[c for c in options if c["audit"]["maximum"]<=1.4]
    assert selected["positions"]==[2]
    outcome=o["outcomes"][0]
    key=outcome["queueKey"]
    q=selected["queues"][key]
    assert q["swaps"]==o["queues"][key]["swaps"][1:2]
    for i,visits in enumerate(q["cases"]):
        page.select_option("#pathCase",value=str(i))
        path=o["paths"][outcome["paths"][i]]
        source=path["prefixSources"][selected["sourceIndex"]]
        rows=path["revisions"][-1]["futures"]["bands"]["stresses"][0]["followups"][source]
        for j in range(3):
            page.select_option("#futureMetric",index=j)
            for k,row in enumerate(rows[j]):
                cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
                assert cells[2]==f'{row["updated"]:.2f}'
                assert int(cells[5])==visits[k][j]["gestationalRelease"]==row["release"]
    page.fill("#errorLimit","1.3")
    assert "Original queue retained" in page.inner_text("#guardResult")
    assert page.is_disabled("#combineTransfers")
    page.check("#includeTransfers")
    page.check("#combineTransfers")
    assert o["matchingsEvaluated"]==253
    assert len(o["combinations"])==4
    assert page.locator("#subsetRows tr").count()==30+len(o["transfers"])+len(o["combinations"])
    for c in o["combinations"]:
        ids=[t[k] for t in c["combined"] for k in ("from","to")]
        assert len(ids)==len(set(ids))
        for key,q in c["queues"].items():
            original=o["alternateQueues"][key]
            def slots(queue):
                return sorted((t["submitted"],t["processed"],t["release"]) for v in queue["cases"] for row in v for t in row)
            assert slots(q)==slots(original)
            for i,visits in enumerate(q["cases"]):
                owner=next((t for t in c["combined"] if i in (t["from"],t["to"])),None)
                single=next((t for t in o["transfers"] if t["transfer"]==owner),None)
                expected=single["queues"][key] if owner else original
                assert visits==expected["cases"][i]
    with page.expect_download() as dl:
        page.click("#save")
    decision=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]["replayDecision"]
    assert decision["combineTransfers"] and decision["balance"]==False
    assert not errors,errors
    print("Selected only swap 2",selected["audit"])
    browser.close()
