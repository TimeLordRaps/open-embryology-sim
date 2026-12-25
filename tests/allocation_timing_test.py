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
    for name,value in dict(credits=12,extra=3,duration=4,scanLag=3).items():
        page.fill("#"+name,str(value))
    page.click("#timing")
    page.wait_for_function("!document.getElementById('timing').disabled",timeout=600000)
    assert page.is_visible("#weakest"),(errors,page.inner_text("#progress"))
    with page.expect_download() as download:
        page.click("#save")
    data=json.loads(download.value.path().read_text())
    search=data["budgetSearch"]
    rows=search["ranking"]
    assert search["allStarts"] and len(rows)==6
    assert rows==sorted(rows,key=lambda r:(-r["both"],r["worst"],-r["readings"],r["plan"]["total"]))
    for r in rows:
        assert len(r["outcomes"])==96
        assert r["both"]==min(o["both"] for o in r["outcomes"])
        assert r["worst"]==max(o["worst"] for o in r["outcomes"])<=.155
        assert r["witness"] in r["outcomes"]
    top=rows[0]
    assert top["plan"]==data["plan"]
    assert top["both"]==data["selectedBoth"]
    assert top["witness"]["served"]==[c["name"] for r in data["results"] if r["both"]==top["both"] for c in r["cases"] if c["both"]]
    print(page.inner_text("#weakest"),top["plan"],top["worst"],search["distinctQueues"])
    page.click("#rankTitle")
    page.locator("#rankBody button").last.click()
    for k in ("surge","pause"):
        assert page.input_value("#"+k)==str(rows[-1]["witness"][k])
    page.click("#reset")
    assert not page.is_visible("#weakest")
    assert not errors,errors
    browser.close()
