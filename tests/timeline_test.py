import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"), headless=True)
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    assert page.locator("#history tr").count() == 1
    page.select_option("#site", "Valley")
    assert "Unavailable" in page.inner_text("#access")
    page.click("#next")
    previous = page.inner_text("#summary")
    page.click("#next")
    assert page.inner_text("#summary") == previous
    assert "Missing" in page.inner_text("#history")
    page.select_option("#person", "1")
    assert page.locator("#history tr").count() == 1
    page.click("#next")
    page.click("#other")
    assert page.input_value("#person") == "1"
    assert page.input_value("#visit") == "1"
    page.locator("#drift").press("End")
    assert "4.00" in page.inner_text("#summary")
    page.click("#loop")
    page.wait_for_function("comparison.repeats.length >= 3")
    page.click("#loop")
    assert page.evaluate("timer===null")
    with page.expect_download() as download:
        page.click("#save")
    report = json.loads(download.value.path().read_text())
    assert len(report["repeats"]) >= 3
    assert all(abs(r["delta"] - 4) < 1e-9 for r in report["repeats"])
    assert len(report["shadow"]) == 1
    assert report["settings"]["drift"] == 0.5
    assert len(report["trial"]["history"]) == 2
    assert page.evaluate("r=>JSON.stringify(simulate(cases[1],r.index,2000,r.settings))===JSON.stringify(r.trial)",report)
    page.click("#loop")
    page.click("#reset")
    assert page.evaluate("timer===null") and not page.inner_text("#runs")
    assert "0.00" in page.inner_text("#summary")
    page.set_viewport_size({"width":390,"height":844})
    for target in ["pregnancy.html", "research.html"]:
        page.locator("#plot svg").wait_for(state="visible")
        assert page.evaluate("document.documentElement.scrollWidth<=390")
        assert page.evaluate("document.querySelector('#plot svg').clientWidth>240")
        page.click("#other")
        page.wait_for_url("**/"+target+"**")
        page.locator("#plot svg").wait_for(state="visible")
    assert not errors, errors
    print("Timeline, missing visit, controls, export replay, reset and mobile width passed")
    browser.close()


