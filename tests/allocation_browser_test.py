import os
from pathlib import Path
import hashlib
import json
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent.parent
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,args=["--disable-gpu"])
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"pages/pregnancy.html").as_uri())
    page.click('a[href="pages/allocation.html"]')
    page.wait_for_selector("#choices button.active")
    assert page.inner_text("#status").startswith("6 of 8")
    assert page.locator("#cases article").count()==8
    for cap,both in [(0,4),(14.91,4),(14.92,5),(15.24,5),(15.25,6),(16.71,6),(16.72,7)]:
        page.fill("#limit",str(cap))
        assert page.inner_text("#status").startswith(str(both)+" of 8")
        assert page.locator("#choices button:enabled").count()==both-3
        assert page.locator("#changes div").count()==both-4
    page.fill("#exact","14.92")
    page.press("#exact","Enter")
    assert page.inner_text("#status").startswith("5 of 8")
    page.fill("#exact","21")
    page.press("#exact","Enter")
    assert page.input_value("#exact")=="14.92"
    page.fill("#limit","16.72")
    for width in [360,1280]:
        page.set_viewport_size({"width":width,"height":845})
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert page.evaluate("Array.from(document.querySelectorAll('section,article')).every(e=>e.scrollWidth<=e.clientWidth)")
    page.locator("#choices button").nth(1).click()
    with page.expect_download() as dl:
        page.click("#save")
    payload=json.loads(dl.value.path().read_text())
    assert payload["capPercent"]==16.72 and payload["selectedBoth"]==5
    assert payload["results"]==page.evaluate("allocationSnapshot.results")
    assert sum(r["tested"] for r in payload["results"])==15148
    # Digests are of the source text with CRLF normalized to LF (see src/build_allocation.js).
    for name,digest in payload["sources"].items():
        assert hashlib.sha256((root/"src"/name).read_bytes().replace(b"\r\n",b"\n")).hexdigest()==digest,name
    assert not errors,errors
    print("Timeline link, cutoffs, manual choice, layout, export and source hashes passed")
    browser.close()
