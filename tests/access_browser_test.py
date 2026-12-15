import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    def expect(text):
        assert text in page.inner_text("#networkResult"),page.inner_text("#networkResult")
    expect("22 units · 24 hours")
    page.select_option("#site","Valley")
    expect("39 units · 12 hours")
    page.fill("#budget","38")
    expect("exceeds budget by 1")
    page.fill("#budget","")
    assert page.is_disabled("#exportAccess")
    assert "39 units" not in page.inner_text("#networkResult")
    page.fill("#budget","39")
    page.fill("#delay","12")
    expect("39 units · 24 hours")
    page.fill("#delay","13")
    expect("1 hour late")
    page.fill("#delay","0")
    page.select_option("#outage","Ridge")
    expect("3 hours late")
    page.select_option("#hours","48")
    expect("26 units · 27 hours")
    page.select_option("#person","1")
    page.click("#next")
    with page.expect_download() as download:
        page.click("#exportAccess")
    data=json.loads(download.value.path().read_text())
    assert data["caseName"]=="Clover" and data["week"]==18
    assert page.evaluate("r=>JSON.stringify(accessPlan(r.input,access))===JSON.stringify(r.out)",data)
    assert len(data["out"]["selected"]["items"])==3
    page.select_option("#hours","8")
    expect("No feasible plan")
    for checkbox in page.locator("#required input").all():
        checkbox.uncheck()
    assert page.is_disabled("#exportAccess")
    page.locator("#required input").first.check()
    expect("1 unit · 1 hour")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Budget, outage, deadline, input clearing, export replay, mobile layout passed")
    browser.close()

