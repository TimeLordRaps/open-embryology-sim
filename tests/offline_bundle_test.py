"""Smoke test: offline bundles render standalone with no external requests."""
import os
import pathlib

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
errors = []
requests = []

with sync_playwright() as pw:
    edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    if os.environ.get("SIM_TEST_BROWSER") or not os.path.exists(edge):
        kind = os.environ.get("SIM_TEST_BROWSER", "msedge")
        browser = pw.chromium.launch(channel=None if kind == "bundled" else kind)
    else:
        browser = pw.chromium.launch(executable_path=edge)
    page = browser.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: requests.append(r.url))
    pages = sorted(p.name for p in (ROOT / "offline").glob("*-offline.html"))
    assert len(pages) == 11, pages
    for name in pages:
        target = (ROOT / "offline" / name).as_uri()
        page.goto(target)
        page.wait_for_timeout(1500)
        text = page.inner_text("body")
        assert len(text) > 200, (name, len(text))
        print(name, "rendered, body chars:", len(text))
    browser.close()

external = [u for u in requests if not u.startswith("file://")]
assert not external, external
assert not errors, errors
print("PASS offline bundles: 11 pages render standalone, no external requests, no console errors")
