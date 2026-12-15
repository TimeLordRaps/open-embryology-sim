import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

with sync_playwright() as driver:
    browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"), headless=True)
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "index.html").resolve().as_uri())
    for idx in range(4):
        page.locator("nav button").nth(idx).click()
        with page.expect_download() as download:
            page.click("#save")
        report = json.loads(download.value.path().read_text())
        out = report["out"]
        print(idx, out["filled"], out["short"], out["packHours"])
        assert page.evaluate("x=>JSON.stringify(plan(x.input))===JSON.stringify(x.out)",report)
        assert out["short"] == [0,15,15,20][idx]
    page.click("summary")
    edited = json.loads(page.input_value("#editor"))
    for route in edited["routes"]:
        route["cleared"] = False
    page.fill("#editor", json.dumps(edited))
    page.click("#apply")
    assert "95 short" in page.inner_text("#result")
    page.fill("#editor", "{}")
    assert page.is_disabled("#save") and not page.inner_text("#result")
    page.click("#apply")
    page.fill("#extra","2")
    assert page.is_disabled("#save") and not page.inner_text("#result")
    page.locator("nav button").first.click()
    page.fill("#delay","-1")
    assert page.is_disabled("#save")
    page.fill("#delay","0")
    assert "95 planned" in page.inner_text("#result")
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors, errors
    browser.close()

