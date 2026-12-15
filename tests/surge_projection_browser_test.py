import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(8000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    body=page.locator("#projectionResult")
    assert "Week 20 · 170" in body.inner_text() and "Week 30 · 281" in body.inner_text(),(errors,body.inner_text())
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill("#elapsed","46")
    assert "281" not in body.inner_text()
    page.fill("#elapsed","104")
    assert body.inner_text().count("Week 30 · 281")==2
    page.select_option("#profile","Clover")
    page.select_option("#dimension","Femur Length")
    assert body.inner_text().count("Week 32 · 61")==2
    with page.expect_download() as download:
        page.click("#saveProjection")
    record=json.loads(download.value.path().read_text())
    assert page.evaluate("""r=>JSON.stringify(surgeProjection(r.input,surgePlan(r.input,access),r.replay.choice))===JSON.stringify(r.replay)""",record)
    page.fill("#elapsed","169")
    assert page.is_disabled("#saveProjection") and not body.locator("table").count()
    page.fill("#elapsed","24")
    page.fill("#budget","0")
    assert "Unassigned" in body.inner_text()
    page.click("#example")
    assert page.input_value("#position")=="3"
    assert not errors,errors
    browser.close()
    print("Mobile queue projection, history switching, invalidation and export replay passed")
