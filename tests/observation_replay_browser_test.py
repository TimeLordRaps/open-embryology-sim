import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as engine:
    browser=engine.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.goto((Path(__file__).resolve().parent.parent / "pages" / "observation_replay.html").resolve().as_uri())
    def history():
        return [r.locator("td").all_text_contents()[1:3] for r in page.locator("#changes tr").all()
                if r.locator("td").first.inner_text()=="Keep place"]
    def gap_counts():
        values=[list(map(int,row.locator("td").all_text_contents()[1:5])) for row in page.locator("#gapRows tr").all()]
        assert len(values)==3 and all(sum(row)==211 for row in values)
        return values
    assert gap_counts()==[[20,143,3,45],[27,136,7,41],[25,138,3,45]]
    def impact():
        return page.locator("#impactRows tr").first.locator("td").all_text_contents()[1:]
    assert [row.locator("td").last.inner_text() for row in page.locator("#impactRows tr").all()]==["0.24","0.22","0.23"]
    for width in [390,1280]:
        page.select_option("#metric",index=0)
        page.set_viewport_size({"width":width,"height":844})
        def repeats():
            return [r.locator("td").all_text_contents()[1:] for r in page.locator("#repeatRows tr").all()]
        assert repeats()==[["0","Unknown","0","Unknown","0","Unknown"]]*3
        page.select_option("#second","0")
        page.select_option("#lag","0")
        page.locator("#day").press("End")
        baseline=page.inner_text("#cards")
        page.select_option("#repeatMode","on")
        assert page.inner_text("#cards")==baseline
        assert [r[::2] for r in repeats()]==[[n,"211",n] for n in ["23","34","28"]]
        assert all(r[-1].endswith("%") for r in repeats())
        page.select_option("#second","off")
        assert all(r[2:]==["0","Unknown","0","Unknown"] for r in repeats())
        page.locator("#day").press("Home")
        assert repeats()==[["0","Unknown","0","Unknown","0","Unknown"]]*3
        page.select_option("#repeatMode","off")
        page.select_option("#person","16")
        page.select_option("#second","0")
        page.locator("#day").press("End")
        assert history()==[["42","18"],["84","18, 30"],["98","18, 24, 30"]]
        assert impact()[:4]==["23.56","Available","Available","0.00"]
        page.select_option("#scanNoise","1")
        saved=page.inner_text("#cards")
        page.select_option("#actualNoise","6")
        def coverage():
            return page.locator("#calRows tr").first.locator("td").all_text_contents()
        assert coverage()[2:5]==["1222 / 2000","61.10%","79.95%"]
        page.select_option("#actualBias","0.9")
        assert coverage()[3]=="69.35%"
        assert page.inner_text("#cards")==saved
        page.select_option("#actualNoise","3")
        page.select_option("#actualBias","0")
        page.select_option("#scanNoise","3")
        original=page.inner_text("#cards")
        for growth,expected in [("-0.5",["69.35%","79.65%"]),("0",["73.30%","79.10%"]),("0.9",["88.55%","81.05%"])]:
            page.select_option("#actualGrowth",growth)
            assert coverage()[3:5]==expected and coverage()[5]==expected[0]
            assert page.inner_text("#cards")==original
        page.select_option("#actualGrowth","0.5")
        def mixed():
            return page.locator("#mixRows tr").first.locator("td").all_text_contents()
        original_mix=mixed()
        def adaptive_score():
            return page.locator("#adaptScores tr").nth(1).locator("td").all_text_contents()
        case_weights=page.inner_text("#adaptCases")
        def stress_row():
            return page.locator("#stressRows tr").nth(2).locator("td").all_text_contents()
        def correction_rows():
            return [r.locator("td").all_text_contents()[3:] for r in page.locator("#correctionRows tr").all()]
        assert len(correction_rows())==4 and all(r==stress_row()[1:] for r in correction_rows())
        assert stress_row()[4:]==["76.55% · 36.49","36.56"]
        page.select_option("#stressNoise","1")
        assert stress_row()[4:]==["74.22% · 39.86","40.75"]
        page.select_option("#stressShare","1")
        assert stress_row()[4:]==["71.45% · 41.38","41.90"]
        page.select_option("#stressShare","2")
        assert stress_row()[4:]==["69.64% · 42.63","42.74"]
        for idx,rule in enumerate(["equal","adaptive","quarter","half"]):
            page.select_option("#correctionRule",rule)
            assert correction_rows()[0]==page.locator("#stressRows tr").nth(idx).locator("td").all_text_contents()[1:]
        page.select_option("#correctionRule","quarter")
        assert len(set(tuple(r) for r in correction_rows()))==4
        assert page.inner_text("#adaptCases")==case_weights
        page.select_option("#stressShare","0")
        page.select_option("#stressStart","-0.6")
        assert "final persistence -0.6, -0.2, 0.2" in page.inner_text("#stressTitle")
        assert page.inner_text("#adaptCases")==case_weights
        page.select_option("#stressStart","0.6")
        page.select_option("#stressNoise","0")
        assert page.locator("#adaptCases tr").first.locator("td").count()==8
        def branches():
            return [row.locator("td").all_text_contents() for row in page.locator("#adaptScores tr").all()][2:]
        assert branches()==[["25% flip","24.90","82.30%","31.64","79.69%","32.47"],
                            ["50% flip","25.08","79.98%","33.26","84.59%","30.04"]]
        assert adaptive_score()[2:]==["82.59%","29.01","67.20%","47.98"]
        page.select_option("#adaptStart","0")
        assert adaptive_score()[2:4]==adaptive_score()[4:]
        assert all(row[2:4]==row[4:] for row in branches())
        assert page.inner_text("#adaptCases")==case_weights
        page.select_option("#adaptStart","0.8")
        def weighted():
            return [row.locator("td").all_text_contents() for row in page.locator("#weightRows tr").all()]
        page.select_option("#weightEnd","0")
        before=weighted()
        assert [r[3] for r in before]==["65.71%","76.94%","82.51%","60.10%"]
        assert before[1][1:3]==original_mix[1:3]
        page.select_option("#weightEnd","3")
        after=weighted()
        assert [r[1:3] for r in after]==[r[1:3] for r in before]
        assert [r[3] for r in after]==["87.83%","84.34%","72.08%","85.32%"]
        page.select_option("#weightMode","once")
        assert weighted()[1][1:3]==page.locator("#mixRows tr").last.locator("td").all_text_contents()[1:3]
        page.select_option("#weightMode","same")
        assert original_mix[4:]==["80.50%","23.56","25.05"]
        for late,expected in [("-0.5",["67.70%","79.65%","-12.25"]),("0",["72.85%","79.25%","-7.10"]),("0.9",["87.85%","80.60%","7.90"]),("0.5",["79.95%","79.95%","0.00"])]:
            page.select_option("#lateGrowth",late)
            row=coverage()
            assert mixed()[1:3]==original_mix[1:3]
            assert mixed()[3]==expected[0]
            assert mixed()[4]=={"-0.5":"77.75%","0":"78.30%","0.9":"84.15%","0.5":"80.50%"}[late]
            assert [row[3],row[4],row[-1]]==expected and row[-2]=="79.95%",row
            assert page.inner_text("#cards")==original
        page.select_option("#lateGrowth","same")
        blood=page.inner_text("#bloodCards")
        gaps=gap_counts()
        for noise,expected in [("1",["21.48","21.36","21.25"]),("3",["23.56","23.25","22.46"]),("6",["27.24","27.09","25.12"])]:
            page.select_option("#scanNoise",noise)
            for bias,value in zip(["0","0.5","0.9"],expected):
                page.select_option("#scanBias",bias)
                assert impact()[0]==value
                assert page.locator("#changes tr").nth(2).locator("td").last.inner_text()==value
                assert gap_counts()==gaps and page.inner_text("#bloodCards")==blood
        assert page.inner_text("#cards")!=original
        page.select_option("#scanNoise","3")
        page.select_option("#scanBias","0")
        assert page.inner_text("#cards")==original
        page.select_option("#second","14")
        assert history()==[["42","18"],["98","18, 24, 30"]]
        page.select_option("#second","off")
        assert history()==[["42","18"],["98","18, 24"]]
        assert impact()[:4]==["37.50","Available","13.94","13.94"]
        page.locator("#day").press("Home")
        assert impact()[:4]==["48.71","11.21","Not due","11.21"]
        assert page.locator("#adaptCases tr").first.locator("td").all_text_contents()[1:4]==["33.3%"]*3
        assert coverage()[1]=="18" and coverage()[3]==coverage()[4]
        page.locator("#day").fill("84")
        assert impact()[:4]==["48.71","11.21","24.89","25.15"]
        page.select_option("#second","0")
        assert impact()[:4]==["23.82","0.26","Available","0.26"]
        page.locator("#day").press("End")
        page.select_option("#second","3")
        for i in range(3):
            page.select_option("#metric",index=i)
            assert history()[1]==["87","18, 30"]
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#day").press("Home")
        assert history()==[["42","18"]]
        page.select_option("#person","0")
        page.select_option("#bloodMode","shared")
        page.select_option("#opening","0")
        page.select_option("#depot","0")
        assert "No pack" in page.inner_text("#bloodCards")
        assert "Not collected" in page.inner_text("#bloodCards")
        assert "grams per litre" not in page.inner_text("#bloodCards")
        page.locator("#day").press("End")
        growth=page.inner_text("#cards")
        assert "grams per litre" not in page.inner_text("#bloodCards")
        page.select_option("#opening","20")
        assert "114 grams per litre" in page.inner_text("#bloodCards")
        assert "116 grams per litre" in page.inner_text("#bloodCards")
        assert "range -4 to 8" in page.inner_text("#bloodChange")
        assert all(row[2:]==[0,0] for row in gap_counts())
        page.select_option("#secondSupply","empty")
        assert all(row[:2]==[0,0] for row in gap_counts())
        assert "Week 32 blood · No pack" in page.inner_text("#gapCards")
        assert "114 grams per litre" in page.inner_text("#bloodCards")
        assert "116 grams per litre" not in page.inner_text("#bloodCards")
        assert "unavailable" in page.inner_text("#bloodChange")
        page.select_option("#opening","0")
        page.select_option("#secondSupply","full")
        assert "116 grams per litre" in page.inner_text("#bloodCards")
        assert "114 grams per litre" not in page.inner_text("#bloodCards")
        assert "unavailable" in page.inner_text("#bloodChange")
        page.select_option("#opening","20")
        page.select_option("#secondSupply","same")
        page.select_option("#bloodMode","case")
        varied=page.inner_text("#bloodCards")
        assert "114 grams per litre" not in varied or "116 grams per litre" not in varied
        page.select_option("#bloodError","0")
        assert page.inner_text("#bloodCards")==varied
        assert page.inner_text("#cards")==growth
        page.select_option("#bloodError","3")
        page.select_option("#bloodMode","shared")
        page.locator("#day").press("Home")
        page.locator("#day").press("ArrowRight")
        assert "unavailable" in page.inner_text("#bloodChange")
        assert "Week 32 blood · Not due" in page.inner_text("#gapCards")
        page.select_option("#hour","13")
        assert "Week 24 blood · Reporting · 37 hours" in page.inner_text("#gapCards")
        assert "grams per litre" not in page.inner_text("#bloodCards")
        page.select_option("#hour","14")
        assert "Week 24 blood · Available · 38 hours" in page.inner_text("#gapCards")
        assert "114 grams per litre" in page.inner_text("#bloodCards")
        page.select_option("#opening","0")
        page.select_option("#depot","40")
        page.select_option("#dispatch","72")
        assert "grams per litre" not in page.inner_text("#bloodCards")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    browser.close()
    print("Late, simultaneous, missing and delayed release histories passed at both widths")
