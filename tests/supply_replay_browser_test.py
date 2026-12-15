import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import json
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    def export():
        with page.expect_download() as download:
            page.click("#saveSupply")
        data=json.loads(download.value.path().read_text())
        assert page.evaluate("r=>JSON.stringify(supplyReplay(r.selected,r.input.lanes,r.settings))===JSON.stringify(r.result)",data)
        return data["result"]
    print(page.inner_text("#supplySummary"),page.inner_text("#minimumOpening"))
    base=export()
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.click("#tryMinimum")
    optimum=export()
    assert all(r["planned"]==r["start"] for r in optimum["rows"])
    assert optimum["onTime"]==26
    page.fill("#opening",str(base["minimumOpening"]-1))
    assert any(r["planned"]!=r["start"] for r in export()["rows"])
    page.fill("#opening","0")
    page.fill("#depot","0")
    assert export()["unfilled"]==100
    page.fill("#dispatch","")
    assert page.is_disabled("#saveSupply") and not page.locator("#tryMinimum").count()
    page.fill("#dispatch","0")
    page.fill("#budget","0")
    assert page.is_hidden("#supply") and page.is_disabled("#saveSupply")
    page.select_option("#origin","Rotate sites")
    page.fill("#budget","23")
    assert len(export()["rows"])<100
    page.click("#large")
    assert export()["unfilled"]==1000
    assert not errors,errors
    print("Mobile supply export, minimum, invalid settings, partial coverage and 1000 arrivals passed")
    browser.close()
