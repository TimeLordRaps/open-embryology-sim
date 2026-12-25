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
    page.fill("#errorLimit","9.56")
    with page.expect_download() as dl:
        page.click("#save")
    o=json.loads(dl.value.path().read_text())["budgetSearch"]["observed"]
    d=o["replayDecision"]
    assert d["queueSource"]=="combinations",d
    c,=[c for c in o["combinations"] if c["combined"]==d["combined"]]
    assert len(c["combined"])==2
    assert c["audit"]["maximum"]<=9.56<o["errorAudit"]["maximum"]
    options=o["prefixes"]+o["subsets"]+o["transfers"]
    best=max((x["shares"] for x in options if x["audit"]["maximum"]<=9.56),default=[])
    print("Combined",c["combined"],"worst",c["audit"]["maximum"],"share change",next(((a,b) for a,b in zip(best,c["shares"]) if a!=b),None))
    assert c["shares"]>=best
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
                    cells=page.locator("#updateRows tr").nth(k).locator("td").all_text_contents()
                    assert cells[2]==f'{row["updated"]:.2f}'
                    assert int(cells[5])==q["cases"][i][k][j]["gestationalRelease"]==row["release"]
    page.uncheck("#combineTransfers")
    assert "Partial balancing applied 2 swaps" not in page.inner_text("#carryNote")
    assert not errors,errors
    browser.close()
