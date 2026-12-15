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
    for name,value in dict(scan=4,laboratory=1,backup=0,credits=10).items():
        page.fill("#"+name,str(value))
    def run(button,workload,expected):
        for k,v in workload.items():
            page.fill("#"+k,str(v))
        page.click("#"+button)
        page.wait_for_function("!document.getElementById('run').disabled",timeout=240000)
        assert "Recalculated locally" in page.inner_text("#applied"),page.inner_text("#progress")
        with page.expect_download() as saved:
            page.click("#save")
        data=json.loads(saved.value.path().read_text())
        assert data["workload"]==workload
        assert data["scenario"]==dict(surge=workload["surge"],pause=workload["pause"])
        totals=(sum(w is not None for c in data["baseline"] for w in c["weeks"]),
                sum(c["blood"] for c in data["baseline"]),data["results"][0]["both"])
        assert totals==expected,totals
        print(button,workload,totals)
        return data
    run("run",dict(extra=50,duration=4,surge=0,pause=-4),(0,4,0))
    late=dict(extra=50,duration=4,surge=7,pause=0)
    result=run("optimize",late,(15,4,3))
    row,=result["budgetSearch"]["ranking"]
    assert row["blood"]==4 and row["readings"]==15
    page.click("#rankTitle")
    page.fill("#extra","0")
    page.locator("#rankBody button").first.click()
    assert page.input_value("#extra")=="50"
    page.click("#reset")
    assert [page.input_value("#"+k) for k in late]==["17","2","0","0"]
    assert not errors,errors
    browser.close()
