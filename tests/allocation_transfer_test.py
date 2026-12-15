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
    for k,v in dict(credits=20,extra=0,duration=0,scanLag=0,labLag=1).items():
        page.fill("#"+k,str(v))
    page.select_option("#priority","fair")
    page.click("#advance")
    page.wait_for_function("!document.getElementById('advance').disabled",timeout=240000)
    assert page.is_visible("#matched"),(errors,page.inner_text("#progress"))
    page.click("#weekly summary")
    page.click("#sequence summary")
    page.select_option("#releaseMode",value="guarded")
    page.fill("#errorLimit","9")
    assert "Original queue retained" in page.inner_text("#guardResult")
    page.check("#includeTransfers")
    assert "Clover 1" in page.inner_text("#guardResult")
    with page.expect_download() as dl:
        page.click("#save")
    o=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]
    d=o["replayDecision"]
    assert d["includeTransfers"] and d["queueSource"]=="transfers"
    assert len(o["transfers"])==38
    assert all(c["audit"]["maximum"]>9 for c in o["prefixes"]+o["subsets"])
    selected,=[c for c in o["transfers"] if c["transfer"]==d["transfer"]]
    assert 8.9<selected["audit"]["maximum"]<9
    for key,q in selected["queues"].items():
        original=o["alternateQueues"][key]
        assert q["ledger"]==original["ledger"]
        def slots(queue):
            return sorted((t["submitted"],t["processed"],t["release"]) for visits in queue["cases"] for row in visits for t in row)
        assert slots(q)==slots(original)
        assert q["swaps"]==[d["transfer"]]
    outcome=o["outcomes"][0]
    q=selected["queues"][outcome["queueKey"]]
    for i in [d["transfer"]["from"],d["transfer"]["to"]]:
        page.select_option("#pathCase",value=str(i))
        path=o["paths"][outcome["paths"][i]]
        source=path["prefixSources"][selected["sourceIndex"]]
        rows=path["revisions"][-1]["futures"]["bands"]["stresses"][0]["followups"][source]
        for j in range(3):
            page.select_option("#futureMetric",index=j)
            for k,row in enumerate(rows[j]):
                cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
                assert cells[2]==f'{row["updated"]:.2f}'
                assert int(cells[5])==q["cases"][i][k][j]["gestationalRelease"]==row["release"]
    page.uncheck("#includeTransfers")
    assert "Original queue retained" in page.inner_text("#guardResult")
    assert not errors,errors
    print(d,selected["audit"])
    browser.close()
