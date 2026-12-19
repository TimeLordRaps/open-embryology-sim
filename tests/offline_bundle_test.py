"""Smoke test: offline bundles render standalone with no external requests.

Also checks, in a real browser, that the not-for-clinical-use notice is on screen
at the top of each bundle, and that a link a page's script writes after loading
(the pregnancy timeline's visit replay link) is pointed at the bundle.
"""
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
from offline_bundle import PACK_STEMS  # noqa: E402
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
    assert pages == sorted(f"{stem}-offline.html" for stem in PACK_STEMS), pages
    for name in pages:
        target = (ROOT / "offline" / name).as_uri()
        page.goto(target)
        page.wait_for_timeout(1500)
        text = page.inner_text("body")
        assert len(text) > 200, (name, len(text))
        box = page.locator("#clinical-notice").bounding_box()
        assert box and box["height"] > 10 and box["y"] < 200, (name, box)
        assert page.inner_text("#clinical-notice").startswith("Not for clinical use."), name
        print(name, "rendered, body chars:", len(text))
    page.goto((ROOT / "offline" / "pregnancy-offline.html").as_uri())
    page.wait_for_timeout(1500)
    replay = page.locator("#replayLink").get_attribute("href") or ""
    assert replay.startswith("encounter-offline.html?"), replay
    browser.close()

external = [u for u in requests if not u.startswith("file://")]
assert not external, external
assert not errors, errors
print(f"PASS offline bundles: {len(PACK_STEMS)} pages render standalone with the notice on screen, "
      "script-written links point at the pack, no external requests, no console errors")
