import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(6000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "surge.html").resolve().as_uri())
    page.click('a[href="cohort.html"]')
    page.set_default_timeout(20000)
    page.fill("#resSites","3")
    page.fill("#resVariation","6")
    page.fill("#resSlots","12")
    page.click("#runBudget")
    page.locator("#saveBudget:enabled").wait_for()
    result=page.locator("#budgetResults")
    assert "119 of 128" in result.inner_text() and "116 of 128" in result.inner_text(),errors
    assert "448 of 512" in result.inner_text() and "Repeat target missed" in result.inner_text()
    assert result.locator("tbody td").count()==81
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    with page.expect_download() as dl:
        page.click("#saveBudget")
    r=json.loads(dl.value.path().read_text())
    assert page.evaluate("""r=>{
      const p=r.periodSettings;
      const s=periodStudy(r.sequenceOptions,p.duration,p.windowSize,p.cutoff);
      const g=accessBudgets(s,r.settings,r.step,r.required);
      let x;
      do{x=g.next()}while(!x.done);
      return JSON.stringify(x.value)===JSON.stringify(r);
    }""",r)
    page.fill("#budgetRequired","95")
    assert page.is_disabled("#saveBudget") and not result.inner_text()
    page.click("#runBudget")
    page.locator("#saveBudget:enabled").wait_for()
    assert "Target missed" in result.locator("article").nth(1).inner_text()
    page.click("#runBudget")
    page.fill("#resVariation","0")
    assert not result.inner_text() and page.is_disabled("#saveBudget")
    page.click("#runBudget")
    page.locator("#saveBudget:enabled").wait_for()
    assert "no separate validation" in result.inner_text()
    page.fill("#budgetStep","0")
    page.click("#runBudget")
    assert "whole step" in result.inner_text() and page.is_disabled("#saveBudget")
    assert not errors,errors
    browser.close()
    print("Mobile budget grid, replay, cutoff failure, fixed demand and invalidation passed")
