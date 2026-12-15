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
    page.click("#latePanel summary")
    for pair in (0,95):
        page.select_option("#pair",value=str(pair))
        obs=result["budgetSearch"]["observed"]
        timing=obs["outcomes"][pair]
        for i in range(8):
            page.select_option("#pathCase",value=str(i))
            late=obs["latePaths"][timing["latePaths"][i]]
            assert late["initial"]==obs["queues"][timing["queueKey"]]["initial"][i]
            for j in range(3):
                page.select_option("#futureMetric",index=j)
                for k,v in enumerate(late["visits"]):
                    rolling=late["rolling"]["visits"][k]
                    assert rolling["ids"]==v["used"]
                    m=rolling["metrics"][j]
                    shown=page.locator("#rollingRows tr").nth(k).locator("td").all_text_contents()
                    assert shown[1:5]==[f'{m[x]:.4f}' for x in ("frozen","lateOnly","followOnly","both")]
                    assert shown[5]==(", ".join(map(str,m["used"])) or "None")
                    cells=page.locator("#lateRows tr").nth(k).locator("td").all_text_contents()
                    assert cells[2:5]==[f'{len(v["used"])}/6',f'{v["frozen"][j]["mean"]:.2f}',f'{v["updated"][j]["mean"]:.2f}']
                    assert v["used"]==[n for n,w in enumerate(late["initial"]) if w<v["hospital"]]
            for n,w in enumerate(late["initial"]):
                expected=next((str(v["week"]) for v in late["visits"] if v["hospital"]>w),"Beyond horizon")
                assert page.locator("#arrivalRows tr").nth(n).locator("td").all_text_contents()[2:]==[str(w),expected]
    assert not errors,errors
    print("Late arrivals and forecasts matched for two timing pairs, eight pregnancies and three measurements")
    browser.close()
