import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":360,"height":844})
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "allocation.html").resolve().as_uri())
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    original=page.inner_text("#applied")
    def run():
        page.click("#run")
        page.wait_for_function("!document.getElementById('run').disabled",timeout=240000)
    page.fill("#scan","8")
    page.fill("#backup","1")
    assert "Over budget" in page.inner_text("#quote")
    run()
    assert "exceeding the budget" in page.inner_text("#progress")
    assert page.inner_text("#applied")==original
    page.fill("#credits","20")
    page.fill("#backup","3")
    run()
    assert "cannot exceed" in page.inner_text("#progress")
    page.fill("#backup","1")
    run()
    assert "Recalculated locally" in page.inner_text("#applied"),page.inner_text("#progress")
    assert "20 of 20" in page.inner_text("#applied")
    with page.expect_download() as download:
        page.click("#save")
    data=json.loads(download.value.path().read_text())
    assert data["selection"]["choice"] is None
    assert data["plan"]==dict(scan=8,laboratory=2,backup=1,credits=20,hold=0,cost=18,standbyCost=1,premium=1,total=20,remaining=0)
    assert sum(w is not None for c in data["baseline"] for w in c["weeks"])==22
    print(page.inner_text("#applied"),page.inner_text("#status"))
    page.click("#reset")
    assert page.inner_text("#applied")==original
    assert "15 / 16" in page.inner_text("#quote")
    assert not errors,errors
    browser.close()
