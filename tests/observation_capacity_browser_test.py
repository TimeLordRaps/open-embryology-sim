import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as engine:
    browser=engine.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    for width in [390,1280]:
        page=browser.new_page(viewport={"width":width,"height":900})
        errors=[]
        page.on("pageerror",lambda error:errors.append(str(error)))
        page.goto((Path(__file__).resolve().parent.parent / "pages" / "observation_capacity.html").resolve().as_uri())
        assert page.inner_text("#entry")=="45 / 144"
        assert page.inner_text("#delivery")=="4 / 144"
        page.locator("input").nth(2).check()
        assert page.inner_text("#changes")=="0 / 4"
        for box in page.locator("input").all():box.check()
        assert page.inner_text("#entry")=="144 / 144"
        assert page.inner_text("#delivery")=="96 / 144"
        page.select_option("#policy","local")
        assert "step 111" in page.inner_text("#proof")
        assert not page.locator("#options button").filter(has_text="Delivery").count()
        page.select_option("#policy","pooled")
        page.locator("#options button").filter(has_text="Delivery").first.click()
        assert page.locator("#metrics tr").nth(1).locator("td").last.inner_text()=="0"
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def successes():
            return [r.locator("td").nth(1).inner_text() for r in page.locator("#backups tr").all()]
        assert successes()[3]=="32 / 48" and successes()[7]=="40 / 48"
        page.select_option("#delay","24")
        assert set(successes())=={"0 / 48"}
        page.select_option("#level","expanded")
        assert successes()[3]=="48 / 48"
        page.select_option("#delay","30")
        assert successes()[3]=="8 / 48"
        assert "step 101" in page.inner_text("#activation")
        page.select_option("#delay","12")
        def pair(index):
            return page.locator("#resilience tr").nth(index).locator("td").all_text_contents()[1:]
        assert pair(6)==["0 / 48","6 / 48"]
        page.select_option("#level","base")
        assert pair(0)==["48 / 48","48 / 48"]
        assert pair(4)==["0 / 48","8 / 48"]
        assert pair(5)==["40 / 48","48 / 48"]
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        def risk():
            return [row.locator("td").all_text_contents()[2] for row in page.locator("#risk tr").all()]
        assert risk()==["51.84%","71.37%","65.92%","76.52%"]
        assert "5.02%" in page.inner_text("#joint")
        def designs():
            return [r.locator("td").all_text_contents()[1:] for r in page.locator("#duplicates tr").all()]
        assert designs()[0]==["76.52%","5.74","126.67","5.0200%"]
        assert designs()[4]==["95.06%","2.04","91.21","0.2520%"]
        page.select_option("#coupling","100")
        assert designs()[0]==designs()[3]
        page.select_option("#coupling","0")
        assert designs()[3]==designs()[4]
        page.select_option("#duplicateSharing","no")
        assert designs()[0][0]==risk()[2]
        assert page.locator("#allocation tr").count()==11
        def best():
            return page.locator("#allocation tr").first.locator("td").all_text_contents()
        page.select_option("#coupling","50")
        page.select_option("#duplicateSharing","yes")
        assert best()==["Link 19 + Link 20","2","82.72%","3.95"]
        assert page.inner_text("#costSummary")=="6 affordable · 4 on the frontier"
        assert page.inner_text("#stressSummary")=="3 of 6 remain affordable · 16 scenarios per placement"
        def stressed():
            return [r.locator("td").all_text_contents() for r in page.locator("#stressRows tr").all()]
        assert stressed()[0][:5]==["Link 19","1.25","Yes","78.84%","61.78%"]
        assert stressed()[1][4]=="61.78%"
        page.select_option("#searchMode","grid")
        assert "100 scenarios" in page.inner_text("#stressSummary")
        assert stressed()[0][4]=="61.78%"
        page.select_option("#searchMode","full")
        assert stressed()[0][4]=="49.75%"
        assert stressed()[0][5].endswith("0.00% / 0.00%")
        page.select_option("#searchMode","corners")
        page.select_option("#premium","0")
        assert stressed()[0][0]=="Link 19 + Link 20"
        page.select_option("#increase","0")
        assert page.inner_text("#stressSummary")=="6 of 6 remain affordable · 4 scenarios per placement"
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.select_option("#inspect","12")
        assert "Hospital 20 · 6.06" in page.inner_text("#siteMeans")
        page.select_option("#cost4","0")
        assert page.locator("#costRows tr").count()==1
        assert page.input_value("#inspect")=="0"
        page.select_option("#cost2","0")
        assert page.locator("#costRows tr").count()==2
        page.select_option("#cost4","40")
        assert page.locator("#costRows tr").count()==11
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.select_option("#extra","18")
        assert best()[2]=="78.14%"
        page.select_option("#budget","0")
        assert best()[0]=="None" and best()[2]=="76.52%"
        page.select_option("#budget","4")
        assert page.locator("#allocation tr").count()==16
        page.select_option("#shareRate","100")
        assert risk()[2:]==["80.00%","81.67%"]
        page.select_option("#processorRate","0")
        page.select_option("#linkRate","0")
        assert risk()==["100.00%"]*4
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        assert not errors,errors
        print(width,"passed")
        page.close()
    browser.close()
