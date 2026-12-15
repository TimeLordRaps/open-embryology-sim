import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(45000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.click("#stockHistory summary")
    page.check("#varyDemand")
    rows=page.locator("#pairedRows tr")
    assert "58 of 128" in rows.last.inner_text(),errors
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.fill("#demandChance","0")
    assert "128 of 128" in rows.last.inner_text()
    page.fill("#demandChance","100")
    assert "0 of 128" in rows.last.locator("td").first.inner_text()
    page.fill("#demandSeed","-1")
    assert not rows.count() and "omits" in page.inner_text("#variableResult")
    page.fill("#demandSeed","12345")
    page.fill("#demandChance","35")
    page.check("#sharedDemand")
    page.fill("#demandExtra","3")
    with page.expect_download() as download:
        page.click("#saveProjection")
    r=json.loads(download.value.path().read_text())
    assert r["ensemble"]["options"]=={"shared":True,"chance":35,"seed":12345,"extra":3}
    assert page.evaluate("""r=>{
       const out=surgePlan(r.input,access);
       const replay=surgeProjection(r.input,out,r.replay.choice);
       return JSON.stringify(stockEnsemble(replay,out,r.stock.settings,r.ensemble.options))===JSON.stringify(r.ensemble);
    }""",r)
    page.uncheck("#varyDemand")
    assert not rows.count()
    assert not errors,errors
    browser.close()
    print("Variable demand, invalidation, mobile layout and export reproduction passed")
