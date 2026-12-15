import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(5000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    def export():
        with page.expect_download() as download:
            page.click("#saveSupply")
        r=json.loads(download.value.path().read_text())
        assert r["version"]=="0.19.0"
        assert page.evaluate("r=>JSON.stringify(supplyReplay(r.selected,r.input.lanes,r.settings))===JSON.stringify(r.result)",r)
        print(r["result"]["allocation"],r["result"]["minimumTotal"],r["result"]["minimumOpening"],r["result"]["unfilled"])
        return r["result"]
    base=export()
    page.click("#tryAllocation")
    assert page.is_disabled("#opening")
    assert all(r["planned"]==r["start"] for r in export()["rows"])
    page.fill("#capHarbor","0")
    page.fill("#roadRidge","15")
    page.fill("#capValley","2")
    changed=export()
    assert changed["unfilled"]>0
    assert changed["ledger"][0]["ship"]==0 and changed["ledger"][2]["arrival"]==30
    page.click("#tryAllocation")
    fixed=export()
    assert all(r["planned"]==r["start"] for r in fixed["rows"])
    page.fill("#localHarbor",str(fixed["allocation"]["Harbor"]-1))
    assert export()["unfilled"]==1
    page.click("#tryMinimum")
    assert not page.is_disabled("#opening") and page.is_disabled("#localHarbor")
    page.fill("#roadRidge","-1")
    assert page.is_disabled("#saveSupply")
    page.fill("#roadRidge","0")
    page.click("#large")
    assert page.input_value("#capHarbor")=="0"
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    browser.close()
