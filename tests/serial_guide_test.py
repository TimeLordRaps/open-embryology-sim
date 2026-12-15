import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"), headless=True)
    page = browser.new_page(viewport={"width":390, "height":900})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(Path("pages/serial_growth.html").resolve().as_uri())
    page.select_option("#scale", "size")
    page.evaluate("""()=>{
      window.guides=[];
      const original=guideGeometry;
      guideGeometry=(...args)=>{
        const g=original(...args);
        guides.push(g);
        return g;
      };
    }""")
    for metric, region in zip(page.locator("#metric option").all_text_contents(),
                              ["Head","Abdomen","Leg A","Head","Head"],strict=True):
        page.select_option("#metric",metric)
        for scope in ("each","all"):
            page.select_option("#scope",scope)
            page.evaluate("window.firstPath=document.querySelector('#paths').firstChild")
            for i, row in enumerate(page.locator("#sizes tr").all()):
                week, median, low, high = row.locator("td").all_text_contents()
                page.locator("#future").fill(week)
                page.locator("#rotation").fill("90")
                g = page.evaluate("guides.at(-1)")
                assert g["region"] == region
                assert abs(g["x"] - (320 + (47*.902 if region=="Leg A" else 0))) < 1e-8
                for width, expected in zip(g["widths"], [low,median,high], strict=True):
                    if expected=="UNKNOWN":
                        assert width is None
                    else:
                        length=width*(3.141592653589793 if "circumference" in metric else 1)
                        assert abs(length/g["unitsPerMillimetre"]-float(expected)) <= .050001
                assert page.evaluate("firstPath===document.querySelector('#paths').firstChild")
                assert median in page.locator("#dimensions").inner_text()
    for week, score in [(18,-2),(23,2),(28,2)]:
        page.locator(f"#week{week}").fill(str(score))
    assert "UNKNOWN" in page.locator("#dimensions").inner_text()
    assert page.evaluate("guides.at(-1).widths[2]===null")
    assert not errors, errors
    browser.close()
print("PASS projected centres, lengths, missing upper endpoint and stable chart across 60 combinations")
