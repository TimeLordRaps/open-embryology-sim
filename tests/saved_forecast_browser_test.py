import os
from pathlib import Path
import json
import subprocess
import tempfile
from playwright.sync_api import sync_playwright
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    page.set_default_timeout(12000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "encounter.html").resolve().as_uri()+"?case=1&visit=1")
    def download(selector):
        with page.expect_download() as d:
            page.click(selector)
        return json.loads(d.value.path().read_text())
    def load(record):
        page.set_input_files("#loadForecast",{"name":"forecast.json","mimeType":"application/json","buffer":json.dumps(record).encode()})
    assert page.is_disabled("#saveForecast")
    page.locator("#hour").fill("11")
    assert page.input_value("#futureWeek")=="24-6"
    saved=download("#saveForecast")
    assert len(saved["source"]["timeline"])==2 and "observed" not in saved["target"]
    assert download("#sourceHistory")==saved["source"]
    page.click("#advance")
    assert page.inner_text("#scoreStatus")=="Pending" and page.is_disabled("#saveScore")
    page.locator("#hour").fill("11")
    assert "-2.94" in page.inner_text("#savedError")
    result=download("#saveScore")
    assert result["forecast"]==saved and result["result"]["observed"]==217
    with tempfile.TemporaryDirectory() as folder:
        target=Path(folder)/"check.json"
        cmd=["node",str((Path(__file__).resolve().parent.parent / "src" / "verify_comparison.js")),str(target)]
        target.write_text(json.dumps(result),encoding="utf-8")
        subprocess.run(cmd,check=True)
        for field in ["result","outcome","forecast"]:
            bad=json.loads(json.dumps(result))
            if field=="result": bad[field]["error"]+=1
            if field=="outcome": bad[field]["timeline"][-1]["observed"]+=1
            if field=="forecast": bad[field]["target"]["center"]+=1
            target.write_text(json.dumps(bad),encoding="utf-8")
            assert subprocess.run(cmd,capture_output=True).returncode==1
    page.click("#rewind")
    assert page.is_disabled("#saveScore") and not page.locator("#savedError").count()
    page.reload()
    load(saved)
    page.get_by_text("Forecast matched local replay.",exact=False).wait_for()
    page.click("#advance")
    page.locator("#hour").fill("11")
    assert download("#saveScore")==result
    saved["target"]["center"]+=1
    load(saved)
    page.get_by_text("File rejected.",exact=False).wait_for()
    assert download("#saveScore")==result
    page.select_option("#visit","1")
    page.select_option("#mode","queued")
    page.click("#advance")
    page.locator("#hour").fill("11")
    assert page.inner_text("#scoreStatus")=="Source history changed"
    assert page.is_disabled("#saveScore")
    page.select_option("#patient","0")
    assert page.inner_text("#scoreStatus")=="Different case or measurement"
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Forecast download, reopen, comparison export, invalid file, rewind, case and history isolation passed")
    browser.close()

