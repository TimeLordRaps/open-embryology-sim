import os
from pathlib import Path
from fractions import Fraction
from playwright.sync_api import sync_playwright
from section_shared_test import load

a,b=load("section_errors.js").values()
grids={"836":a,"6524":load("section_middle.js"),"9226":b}
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/section_view.html").resolve().as_uri())
    for width in (375,1200):
        p.set_viewport_size({"width":width,"height":820})
        for key,test in grids.items():
            training=[g for name,g in grids.items() if name!=key]
            p.select_option("#held",key)
            for j,k in enumerate(test["budgets"]):
                def risk(g,i):
                    return 1-Fraction(g["shared"][i][j]["misses"][0],g["dims"][i])
                axis=min(range(3),key=lambda i:(max(risk(g,i) for g in training),
                    max(g["shared"][i][j]["average"] for g in training),i))
                p.select_option("#inspect",str(k))
                cells=p.locator("#sharedRows tbody tr").nth(j).locator("td").all_text_contents()
                assert cells[:2]==[str(k),"XYZ"[axis]]
                record=test["shared"][axis][j]
                expected=[100*risk(test,axis),record["average"],100*min(risk(test,i) for i in range(3))]
                for text,value in zip(cells[2:],expected):
                    assert abs(float(text[:-1])-float(value))<.00501
                assert f'{record["misses"][0]} of {test["dims"][axis]}' in p.inner_text("#jointResult")
                assert p.locator("#missChart .track").count()==1+sum(bool(v) for v in record["misses"][1:])
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                if key=="6524" and k==32:
                    assert "2.77% mean error instead of 6.57%" in p.inner_text("#sameAxis")
                if j==0:assert p.is_hidden("#sameAxis")
                for r,plan in record["adaptive"].items():
                    p.select_option("#repeatPlanes",r)
                    effort=p.inner_text("#effort")
                    assert f'{plan["incomplete"]} of {test["dims"][axis]}' in effort
                    assert abs(float(effort.split()[1])-plan["effort"])<.00501
                    assert abs(float(p.inner_text("#earlyError").split(" · ")[1].split("%")[0])-plan["absolute"])<.00501
                    values=p.locator("#stopChart > div:not(.track)").all_text_contents()
                    assert [int(v.split(" · ")[1].split()[0]) for v in values]==plan["stops"]+[plan["incomplete"]]
                    peak=max(plan["bias"],key=abs)
                    note=p.inner_text("#earlyBias")
                    if peak:
                        assert list(test["labels"])[plan["bias"].index(peak)].replace("_"," ") in note
                        assert ("above" if peak>0 else "below") in note
                    else:assert "No signed bias" in note
                    comparison=p.locator("#partialRows tbody tr").evaluate_all("rows=>rows.map(r=>Array.from(r.cells,c=>c.textContent))")
                    assert len(comparison)==3
                    for cells,trial in zip(comparison,[plan["completion"]["safe"],plan["partial"],dict(effort=k,absolute=record["average"])]):
                        assert abs(float(cells[1])-trial["effort"])<.00501
                        assert abs(float(cells[2][:-1])-trial["absolute"])<.00501
                    diff=plan["partial"]["absolute"]-plan["completion"]["safe"]["absolute"]
                    assert ("agree" if abs(diff)<.005 else "reduces" if diff<0 else "increases") in p.inner_text("#partialResult")
                    for mode,trial in plan["completion"].items():
                        p.select_option("#completionRule",mode)
                        for field,metric,pos in [("completionCost","effort",0),("completionAccuracy","absolute",3),("completionRisk","negative",6)]:
                            text=p.inner_text("#"+field)
                            assert abs(float(text.split()[pos].rstrip("%."))-trial[metric])<.00501,text
                        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    print("PASS 72 selected plans at both widths")
    browser.close()
