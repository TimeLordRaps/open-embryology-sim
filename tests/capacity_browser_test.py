import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    page.click('a[href="capacity.html"]')
    def late(values):
        assert page.locator(".stats strong").all_text_contents()==[f"{v} late" for v in values],page.inner_text("#result")
    late([0,2,0])
    assert "94 cost units" in page.inner_text("#result")
    page.click("#stagger")
    late([0,0,0])
    page.click("#loss")
    late([0,2,2])
    assert "No on-time solution" in page.inner_text("#result")
    page.fill("#Harbor","3")
    late([0,0,0])
    page.fill("#Harbor","")
    assert page.is_disabled("#export") and not page.locator(".stats").count()
    page.click("#reset")
    page.select_option("#count","4")
    late([0,3,0])
    with page.expect_download() as download:
        page.click("#export")
    record=json.loads(download.value.path().read_text())
    assert len(record["out"]["best"]["encounters"])==4
    assert page.evaluate("r=>JSON.stringify(capacityPlan(r.input,s=>r.catalog[s]))===JSON.stringify(r.out)",record)
    page.fill("#budget1","0")
    assert "No complete comparison" in page.inner_text("#result")
    page.select_option("#count","1")
    late([0,0,0])
    for box in page.locator("#case0 input[type=checkbox]").all():
        box.uncheck()
    assert page.is_disabled("#export")
    page.click("#reset")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Capacity navigation, queue contention, outage, four-case replay and input reset passed")
    browser.close()
