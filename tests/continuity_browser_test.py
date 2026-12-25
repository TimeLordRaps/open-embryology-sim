import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "encounter.html").resolve().as_uri())
    page.select_option("#visit","1")
    page.select_option("#mode","queued")
    page.select_option("#hold","6")
    page.locator("#hour").fill("48")
    assert "Report held" in page.inner_text("#out")
    page.click("#advance")
    page.locator("#hour").fill("11")
    assert "Pending" in page.inner_text("#visitHistory")
    assert "week 24" in page.inner_text("#anchor")
    prior=page.inner_text("#forecast")
    with page.expect_download() as download:
        page.click("#save")
    raw=download.value.path().read_bytes()
    record=json.loads(raw)
    assert record["timeline"][1]["observed"] is None
    assert len(record["plans"])==3
    page.click("#next")
    assert page.input_value("#hour")=="26"
    assert "149" in page.inner_text("#visitHistory")
    assert page.inner_text("#forecast")==prior
    page.reload()
    def load(data):
        page.set_input_files("#loadHistory",{"name":"history.json","mimeType":"application/json","buffer":data})
    load(raw)
    page.get_by_text("Saved history matched local replay.").wait_for()
    assert page.input_value("#hour")=="11" and page.inner_text("#forecast")==prior
    assert "149" not in page.inner_text("#visitHistory")
    record["timeline"][1]["observed"]=149
    load(json.dumps(record).encode())
    page.get_by_text("Could not reproduce this file.",exact=False).wait_for()
    assert "149" not in page.inner_text("#visitHistory")
    page.select_option("#visit","1")
    assert page.input_value("#hold")=="6"
    page.select_option("#budget","0")
    page.click("#advance")
    assert "Unassigned" in page.inner_text("#visitHistory")
    assert "No projection" in page.inner_text("#forecast")
    page.select_option("#patient","0")
    page.select_option("#visit","1")
    assert page.input_value("#budget")=="40"
    page.select_option("#patient","1")
    page.select_option("#visit","1")
    assert page.input_value("#budget")=="0"
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Browser saved-file replay, altered file rejection, late release, missed visit and profile isolation passed")
    browser.close()
