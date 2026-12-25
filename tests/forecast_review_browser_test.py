import os
import json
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
    page.locator("#archive summary").first.click()
    assert "219.94" in page.inner_text("#archive")
    assert page.locator("#archive details").count()==1
    page.click("#advance")
    row=page.locator("#reviewRows tr").last
    assert row.locator("td").all_text_contents()==["24","18 · Alternate · 6 weeks","219.94","—","Pending"]
    page.locator("#hour").fill("11")
    assert row.locator("td").all_text_contents()[-2:]==["217.00","-2.94"]
    assert page.locator("#reviewPanel circle").count()==1
    with page.expect_download() as download:
        page.click("#save")
    raw=download.value.path().read_bytes()
    record=json.loads(raw)
    assert record["review"]["checks"][2]["observed"]==217
    page.click("#rewind")
    assert "Pending" in row.inner_text()
    assert page.locator("#reviewPanel circle").count()==0
    page.reload()
    page.set_input_files("#loadHistory",{"name":"review.json","mimeType":"application/json","buffer":raw})
    page.get_by_text("Saved history matched local replay.").wait_for()
    assert "-2.94" in row.inner_text()
    page.click("#advance")
    page.locator("#hour").fill("11")
    assert page.locator("#reviewPanel circle").count()==2
    assert "1333 hours ahead" in page.inner_text("#trendReview")
    assert "gain 11.38" in page.inner_text("#trendReview")
    page.locator("#hour").fill("10")
    assert "gain 11.38" not in page.inner_text("#trendReview")
    assert "Pending" in page.inner_text("#trendReview")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#patient","0")
    assert page.locator("#archive details").count()==0
    assert not errors,errors
    print("Projection archive, pending, scoring, rewind, saved review, mobile width and case reset passed")
    browser.close()
