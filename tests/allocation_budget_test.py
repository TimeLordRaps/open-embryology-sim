import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "allocation.html").resolve().as_uri())
    def search():
        page.click("#optimize")
        page.wait_for_function("!document.getElementById('optimize').disabled",timeout=600000)
    page.fill("#credits","9")
    search()
    assert "No affordable plan" in page.inner_text("#progress")
    page.fill("#credits","16")
    search()
    assert page.is_visible("#rankTitle"),(errors,page.inner_text("#progress"))
    page.click("#rankTitle")
    page.evaluate("""() => {
        const create=URL.createObjectURL.bind(URL);
        URL.createObjectURL=blob=>{window.exported=blob.text();return create(blob)};
    }""")
    with page.expect_download() as download:
        page.click("#save")
    result=json.loads(page.evaluate("window.exported"))
    failure=download.value.failure()
    if failure is None:
        assert result==json.loads(download.value.path().read_text())
    print("Download failure",failure)
    ranking=result["budgetSearch"]["ranking"]
    print(len(ranking),ranking[0],result["budgetSearch"]["distinctQueues"])
    expected={(s,l,b) for s in range(4,11) for l in range(1,7) for b in range(4)
              if b<=l and 2*s+l+b+1<=16}
    assert len(ranking)==len(expected)==page.locator("#rankBody tr").count()
    assert {(r["plan"]["scan"],r["plan"]["laboratory"],r["plan"]["backup"]) for r in ranking}==expected
    assert ranking==sorted(ranking,key=lambda r:(-r["both"],r["worst"],-r["readings"],r["plan"]["total"]))
    assert all(r["worst"]*100<=15.5 for r in ranking)
    assert result["plan"]==ranking[0]["plan"] and result["selectedBoth"]==ranking[0]["both"]
    page.locator("#rankBody button").last.click()
    assert page.input_value("#scan")==str(ranking[-1]["plan"]["scan"])
    page.click("#reset")
    assert not page.is_visible("#rankTitle")
    assert not errors,errors
    browser.close()
    assert failure is None,failure
