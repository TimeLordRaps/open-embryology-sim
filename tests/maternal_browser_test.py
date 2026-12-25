import os
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "encounter.html").resolve().as_uri())
    def save():
        with page.expect_download() as d:
            page.click("#save")
        return json.loads(d.value.path().read_text())
    def status(blood,scan):
        assert page.inner_text("#bloodStatus")==blood
        assert page.inner_text("#status")==scan
    page.locator("#hour").fill("9")
    status("Pending","Pending")
    assert save()["maternal"]["rows"][-1]["observed"] is None
    assert page.locator("#bloodPanel circle").count()==1
    base=page.inner_text("#forecast")
    page.click("#next")
    status("Available","Pending")
    assert base==page.inner_text("#forecast")
    assert page.locator("#bloodPanel circle").count()==2
    assert page.locator("#bloodRows tr").last.locator("td").all_text_contents()[-2:]==["114","117"]
    page.select_option("#bloodHold","6")
    status("Pending","Pending")
    page.click("#next")
    status("Pending","Available")
    released=save()
    page.click("#next")
    assert page.input_value("#hour")=="16"
    status("Available","Available")
    assert released["snapshot"]["forecast"]==save()["snapshot"]["forecast"]
    page.click("#rewind")
    status("Pending","Pending")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#patient","0")
    page.locator("#hour").fill("48")
    assert page.locator("#bloodRows tr").last.locator("td").all_text_contents()[-2:]==["125","—"]
    page.select_option("#visit","2")
    page.locator("#hour").fill("48")
    status("No recorded value","No recorded value")
    assert not errors,errors
    print("Browser blood-first, scan-first, held report, missing reading and rewind passed")
    browser.close()
