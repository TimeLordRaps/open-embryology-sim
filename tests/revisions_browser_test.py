import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(5000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "encounter.html").resolve().as_uri()+"?case=1&visit=1")
    page.locator("#hour").fill("11")
    page.click("#advance")
    cards=page.locator("#matchedRevisions article")
    page.locator("#hour").fill("10")
    assert cards.count()==0
    page.locator("#hour").fill("11")
    assert cards.count()==2
    for value in ["Target week 30","280.61","277.67","-5.95","-2.94"]:
        assert value in cards.first.inner_text(),cards.first.inner_text()
    assert cards.first.locator("rect").count()==2
    assert page.locator("#matchedRevisions").evaluate("e=>e.scrollWidth<=e.clientWidth")
    page.click("#rewind")
    assert cards.count()==0
    page.locator("#hour").fill("11")
    assert cards.count()==2
    page.select_option("#hold","6")
    assert cards.count()==0
    page.click("#advance")
    assert cards.count()==1 and "Target week 36" in cards.first.inner_text()
    page.click("#rewind")
    assert cards.count()==1
    assert not errors,errors
    browser.close()
    print("Mobile revision panel, release, hold, expired target and rewind passed")
