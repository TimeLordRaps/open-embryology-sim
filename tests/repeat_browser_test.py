import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import sys
sys.path.insert(1, str(Path(__file__).resolve().parent.parent / "src"))
from local_data import derived_json  # the pinned transcription of Sarris et al. 2012 (data/derived/)
LIMITS=derived_json("sarris_limits.js")

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    assert page.is_disabled("#saveRepeat")
    page.select_option("#person","1")
    page.select_option("#visit","3")
    baseline=page.inner_text("#scenarioRows")
    page.locator("#adjust24").fill("1")
    assert "+1.09" in page.inner_text("#repeatResults")
    assert "-0.81" in page.inner_text("#repeatResults")
    assert "0.00 millimetres" in page.inner_text("#anchorShift")
    page.locator("#adjust32").fill("-1")
    assert f"{-295*LIMITS['Head Circumference']['same']/100:.2f}" in page.inner_text("#anchorShift")
    assert baseline==page.inner_text("#scenarioRows")
    page.locator("#week").fill("40")
    assert page.input_value("#adjust32")=="-1"
    with page.expect_download() as download:
        page.click("#saveRepeat")
    report=json.loads(download.value.path().read_text())
    assert page.evaluate("r=>JSON.stringify(repeatExperiment(r.result.metric,r.history,r.result.observer,r.changes))===JSON.stringify(r.result)",report)
    page.select_option("#observer","different")
    assert page.input_value("#adjust32")=="0"
    assert f"{LIMITS['Head Circumference']['different']:.1f}%" in page.inner_text("#limit")
    page.select_option("#metric",index=2)
    assert f"{LIMITS['Femur Length']['different']:.1f}%" in page.inner_text("#limit")
    page.locator("#adjust18").fill("1")
    page.click("#clearRepeat")
    assert page.input_value("#adjust18")=="0"
    page.select_option("#person","0")
    assert page.is_disabled("#saveRepeat")
    page.select_option("#visit","2")
    assert page.locator("#repeatInputs input").count()==1
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Repeat panel, isolated baseline, export replay, resets and missing scan passed")
    browser.close()

