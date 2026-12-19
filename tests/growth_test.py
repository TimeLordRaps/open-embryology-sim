import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"), headless=True)
    page = browser.new_page(viewport={"width":390,"height":844})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "pregnancy.html").resolve().as_uri())
    assert "Outside" in page.inner_text("#values")
    assert "Unavailable" in page.inner_text("#scans")
    # Centiles are computed from the INTERGROWTH-21st equations (no Oxford table is
    # bundled since v0.3.0); the link cites the equations' paper, not a table PDF.
    for index, (metric,median) in enumerate([("Head Circumference",172.5),("Abdominal Circumference",147.7),("Femur Length",31.3)]):
        page.select_option("#metric",index=index)
        assert page.get_attribute("#referenceLink","href")=="https://doi.org/10.1016/S0140-6736(14)61490-2"
        assert page.inner_text("#referenceLink").startswith(metric) and "Lancet 2014, Table 2" in page.inner_text("#referenceLink")
        assert "University of Oxford" not in page.inner_text("#growth")
        page.locator("#week").fill("20")
        assert "Median "+str(median)+" ·" in page.inner_text("#values")
        page.locator("#week").fill("40")
        assert page.locator("#scans tr").count()==1
        assert not page.locator('#refChart circle[fill="#ffc289"]').count()
        assert page.evaluate("document.documentElement.scrollWidth<=390")
    page.select_option("#metric",index=0)
    page.click("#next")
    assert page.input_value("#week")=="20"
    assert page.locator("#scans tr").last.locator("td").all_text_contents()==["20","170","172.5","-2.5"]
    page.click("#next")
    assert page.locator("#scans tr").last.locator("td").all_text_contents()==["26","Missing","240.5","—"]
    page.select_option("#person","1")
    assert page.locator("#scans tr").count()==1
    assert "Outside" in page.inner_text("#values")
    page.click("#next")
    assert page.locator("#scans tr").last.locator("td").all_text_contents()==["18","149","147.9","1.1"]
    assert page.locator("#scenarioRows tbody tr").last.locator("td").first.inner_text()=="38"
    baseline=page.locator("#scenarioRows tbody tr").all_text_contents()
    means=page.locator("#scenarioRows tbody td:nth-child(2)").all_text_contents()
    assert "width change 0.0" in page.inner_text("#delta")
    for value in ["0.8","-0.8"]:
        page.locator("#rho").fill(value)
        trial=page.locator("#scenarioRows tbody tr").all_text_contents()
        assert trial[0]==baseline[0] and trial[-1]!=baseline[-1]
        assert means==page.locator("#scenarioRows tbody td:nth-child(2)").all_text_contents()
        print(value,page.inner_text("#delta"))
    page.locator("#rho").fill("0")
    assert baseline==page.locator("#scenarioRows tbody tr").all_text_contents()
    page.select_option("#spacing","6")
    assert page.locator("#scenarioRows tbody tr").first.locator("td").first.inner_text()=="24"
    page.click("#next")
    assert "11.33" in page.inner_text("#increments")
    assert "217 millimetres" in page.inner_text("#anchor")
    page.click("#next")
    assert "Outside interval" in page.inner_text("#increments")
    page.select_option("#person","0")
    assert not page.inner_text("#scenarioRows")
    assert not page.inner_text("#comparison")
    page.click("#next")
    page.click("#next")
    assert "latest scan missing" in page.inner_text("#anchor")
    assert page.locator("#scenarioRows tbody tr").first.locator("td").first.inner_text()=="32"
    page.click("#next")
    assert "Outside interval" in page.inner_text("#increments")
    assert page.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("Reference boundaries, metric switch, missing scan, case isolation, mobile width passed")
    browser.close()



