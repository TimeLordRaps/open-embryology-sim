"""Smoke test: offline bundles render standalone with no external requests.

Also checks, in a real browser, that the not-for-clinical-use notice is on screen
at the top of each bundle, and that a link a page's script writes after loading
(the pregnancy timeline's visit replay link) is pointed at the bundle.
"""
import os
import pathlib
import sys
from urllib.parse import unquote

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))
from offline_bundle import PACK_STEMS  # noqa: E402
sys.path.insert(1, str(ROOT / "src"))
from local_data import derived_registry  # noqa: E402
errors = []
requests = []
# The pack keeps data/derived/ scripts external on purpose (values whose licence is not cleared,
# built on the user's computer by build_local_data.py). Where one is not built, its <script> tag
# fails to load. Only that failure is expected: a console error whose text is the file-not-found
# message and whose source is ROOT/data/derived/NAME for a NAME in src/derived_registry.js that is
# not on this computer. Any other console error, or any other missing file, still fails the test.
NOT_FOUND = "Failed to load resource: net::ERR_FILE_NOT_FOUND"


def same_file(url):
    """A file:// URL compared as the file it names (Windows paths ignore case)."""
    url = unquote(url)
    return url.casefold() if os.name == "nt" else url


absent = {same_file((ROOT / "data" / "derived" / name).resolve().as_uri()) for name in derived_registry()
          if not (ROOT / "data" / "derived" / name).is_file()}
not_built = set()


def console_error(message):
    if message.type != "error":
        return
    url = (message.location or {}).get("url", "")
    if message.text == NOT_FOUND and same_file(url) in absent:
        not_built.add(url.rsplit("/", 1)[1])
    else:
        errors.append(message.text + (f" ({url})" if url else ""))


with sync_playwright() as pw:
    edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    if os.environ.get("SIM_TEST_BROWSER") or not os.path.exists(edge):
        kind = os.environ.get("SIM_TEST_BROWSER", "msedge")
        browser = pw.chromium.launch(channel=None if kind == "bundled" else kind)
    else:
        browser = pw.chromium.launch(executable_path=edge)
    page = browser.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", console_error)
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
if not_built:
    print("Not built here (data/derived/, expected to be missing from the pack):", ", ".join(sorted(not_built)))
print(f"PASS offline bundles: {len(PACK_STEMS)} pages render standalone with the notice on screen, "
      "script-written links point at the pack, no external requests, no console errors "
      "(other than data/derived/ files not built here)")
