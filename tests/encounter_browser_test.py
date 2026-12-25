import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri()+"?case=1&visit=2")
    page.click("#replayLink")
    page.wait_for_url("**/encounter.html**")
    def export():
        with page.expect_download() as download:
            page.click("#save")
        return json.loads(download.value.path().read_text())["snapshot"]
    assert page.inner_text("#status")=="Pending"
    assert "hour 26" in page.inner_text("#times")
    initial=page.inner_text("#forecast")
    for hour in [3,10]:
        page.click("#next")
        assert page.input_value("#hour")==str(hour)
        assert initial==page.inner_text("#forecast")
    before=export()
    assert before["history"][-1]=={"week":24,"observed":None}
    assert before["revisions"]==[] and page.locator("#revisions").count()==0
    assert before["anchor"]["week"]==18
    page.click("#next")
    assert page.input_value("#hour")=="11"
    after=export()
    assert after["anchor"]=={"week":24,"observed":217}
    assert "-2.94" in page.inner_text("#revisions")
    assert after["revisions"][0]["before"]==before["forecast"][0]["center"]
    assert after["forecast"]!=before["forecast"]
    page.select_option("#mode","queued")
    assert initial==page.inner_text("#forecast")
    assert export()["history"][-1]["observed"] is None
    page.click("#next")
    assert page.input_value("#hour")=="26"
    assert export()["forecast"]==after["forecast"]
    page.click("#rewind")
    assert page.input_value("#hour")=="0"
    assert export()["history"][-1]["observed"] is None
    page.select_option("#budget","0")
    assert page.inner_text("#status")=="Unassigned" and page.is_disabled("#next")
    page.select_option("#budget","40")
    page.select_option("#patient","0")
    page.select_option("#visit","2")
    page.locator("#hour").fill("48")
    assert page.inner_text("#status")=="No recorded value"
    assert export()["anchor"]["week"]==20
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Timeline navigation, release clock, schedule switch, snapshot isolation and mobile width passed")
    browser.close()

