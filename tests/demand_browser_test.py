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
            page.click("#saveDemand")
        r=json.loads(download.value.path().read_text())
        assert page.evaluate("""r=>{
          const trials=demandTrials(r.selected,r.lanes,r.extra,r.burstHour);
          const {ledger}=supplyReplay(r.selected,r.lanes,r.settings);
          return JSON.stringify(burstRisk(trials,r.data,r.lanes,r.risk.chance,r.risk.shared))===JSON.stringify(r.risk)&&JSON.stringify(trials)===JSON.stringify(r.trials)&&
            JSON.stringify(fixedSupplyComparison(trials,ledger,r.settings.depot,r.lanes))===JSON.stringify(r.data);
        }""",r)
        return r["data"]
    base=export()
    assert page.locator("#burstRows tr").count()==8
    page.fill("#burstShared","100")
    page.fill("#burstChance","20")
    assert export()==base
    assert [page.locator("#burstRows tr").nth(i).locator("td").all_text_contents()[3:] for i in (0,1)]==[
        ["97.00","100.00%","125"],["97.00","100.00%","145"]]
    page.fill("#burstChance","101")
    assert page.is_disabled("#saveDemand")
    page.fill("#burstChance","20")
    print(page.inner_text("#demandTotal"),page.inner_text("#demandRows"))
    assert len(base["current"])==8 and all(row["missed"]==0 for row in base["protected"])
    page.click("#tryAllocation")
    current=export()
    print(current["current"][0],max(r["missed"] for r in current["current"]))
    assert current["current"][0]["missed"]==0 and any(r["missed"] for r in current["current"])
    page.fill("#extraRequests","0")
    assert len(export()["current"])==2
    page.fill("#burstHour","")
    assert page.is_disabled("#saveDemand") and not page.is_disabled("#saveSupply")
    page.fill("#burstHour","168")
    page.fill("#extraRequests","500")
    page.fill("#capHarbor","0")
    assert export()["proposed"][0]["ship"]==0
    page.fill("#depot","")
    assert page.is_hidden("#demand") and page.is_disabled("#saveDemand")
    page.fill("#depot","20")
    page.click("#large")
    assert max(r["requests"] for r in export()["current"])==1500
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill("#budget","0")
    assert page.is_hidden("#demand") and page.is_disabled("#saveDemand")
    assert not errors,errors
    browser.close()
