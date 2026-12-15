import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "encounter.html").resolve().as_uri()+"?case=1&visit=1")
    page.select_option("#hold","6")
    with page.expect_download() as download:
        page.click("#save")
    raw=download.value.path().read_bytes()
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.fill("#elapsed","10")
    page.click("#priorVisits summary")
    def load(b):
        page.set_input_files("#importPrior",{"name":"history.json","mimeType":"application/json","buffer":b})
    load(raw)
    page.get_by_text("Snapshot reproduced.",exact=False).wait_for(timeout=5000)
    assert page.input_value("#profile")=="Clover"
    assert page.input_value("#visit")=="2" and page.input_value("#priorhold1")=="6"
    result=page.locator("#earlierResults")
    assert "Pending" in result.inner_text() and "123 grams per litre" in result.inner_text()
    assert "149 millimetres" not in result.inner_text()
    page.fill("#elapsed","11")
    assert "149 millimetres" in result.inner_text()
    page.select_option("#priorbudget1","0")
    assert result.inner_text().count("Unassigned")==2
    page.fill("#depot","90")
    assert result.inner_text().count("Unassigned")==2
    tampered=json.loads(raw)
    tampered["plans"][1]["hold"]=4
    load(json.dumps(tampered).encode())
    page.get_by_text("Could not reproduce snapshot.",exact=False).wait_for(timeout=5000)
    assert result.inner_text().count("Unassigned")==2
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>JSON.stringify(surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice))===JSON.stringify(r.replay)""",record)
    page.click("#resetPrior")
    assert "149 millimetres" in result.inner_text()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#visit","0")
    assert not result.inner_text()
    assert not errors,errors
    browser.close()
    print("Snapshot transfer, tamper rejection, reset, replay and mobile width passed")
