import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
data=derived_json('section_errors.js')
middle=derived_json('section_middle.js')
assert all(e["labels"].keys()==middle["labels"].keys() for e in data.values())
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda err:errors.append(str(err)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    p.click('a[href="section_view.html"]')
    p.wait_for_url("**/section_view.html",wait_until="load")
    assert "13.69%" in p.inner_text("#middleBaseline")
    assert "56.99%" in p.inner_text("#headline")
    p.click("summary")
    for width in (375,1200):
        p.set_viewport_size({"width":width,"height":820})
        for key,entry in data.items():
            p.select_option("#specimen",key)
            assert entry["source"] in p.inner_text("#source")
            for name,label in entry["labels"].items():
                p.select_option("#structure",name)
                third=p.locator("#middleRows tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                assert len(third)==6
                for j,row in enumerate(third):
                    candidate=[max(e["labels"][name]["budget"][axis][j][0] for e in data.values()) for axis in range(3)]
                    chosen=candidate.index(min(candidate))
                    scores=[a[j][0] for a in middle["labels"][name]["budget"]]
                    best=scores.index(min(scores))
                    assert int(row[0])==middle["budgets"][j]
                    for cell,axis,value in zip(row[1:],(chosen,chosen,best),(candidate[chosen],scores[chosen],scores[best])):
                        assert cell[0]=="XYZ"[axis] and abs(float(cell[2:-1])-value)<.00501
                assert "35 of 60" in p.inner_text("#middleOverall")
                other=next(v for k,v in data.items() if k!=key)
                rows=p.locator("#budgetRows tbody tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))")
                assert len(rows)==6
                matches=0
                for j,k in enumerate(entry["budgets"]):
                    a,b=([axis[j][0] for axis in group["budget"]] for group in (label,other["labels"][name]))
                    chosen=min(range(3),key=a.__getitem__)
                    best=min(range(3),key=b.__getitem__)
                    assert rows[j][0]==str(k)
                    for value,axis,error in zip(rows[j][1:],(chosen,chosen,best),(a[chosen],b[chosen],b[best])):
                        assert value.startswith("XYZ"[axis]+" ") and abs(float(value[2:-1])-error)<.00501
                    matches+=b[chosen]==b[best]
                assert f"{matches} of 6" in p.inner_text("#transferSummary")
                assert p.locator("#budgetRows .penalty").count()==6-matches
                p.select_option("#method","indices")
                for j in range(6):
                    step=2**j
                    p.select_option("#stride",str(step))
                    rows=p.locator("#chart article").all_text_contents()
                    assert len(rows)==3
                    for axis,text in enumerate(rows):
                        avg,worst,miss=label["axes"][axis][j]
                        assert f"{miss} of {step} offsets" in text
                        for i,val in enumerate(text.split(" · ")[1:3]):
                            assert abs(float(val.split("%")[0])-[avg,worst][i])<.00501
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                for method in ("centres","edges","published"):
                    p.select_option("#method",method)
                    assert p.is_visible("#warning") and p.is_hidden("#stride")
                    for target in entry["targets"]:
                        p.select_option("#distance",str(target))
                        rows=p.locator("#chart article").all_text_contents()
                        assert len(rows)==3
                        for axis,text in enumerate(rows):
                            n=entry["dims"][axis]
                            span=entry["bounds"][2*axis+1]-entry["bounds"][2*axis]
                            pitch=span/(n if method=="edges" else n-1)
                            if method=="published" and axis==2:
                                pitch=15 if key.endswith("836") else 120
                            step=min(range(1,n+1),key=lambda j:(abs(target-pitch*j),-j))
                            avg,worst,miss=label["axes"][axis][entry["steps"][axis].index(step)]
                            assert f"{miss} of {step} offsets" in text
                            assert f"{pitch*step:.2f} micrometres" in text
                            for i,val in enumerate(text.split(" · ")[1:3]):
                                assert abs(float(val.split("%")[0])-[avg,worst][i])<.00501
                        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print(p.inner_text("#middleBaseline"))
    before=p.locator("#middleRows tbody tr td:nth-child(2)").all_text_contents()
    p.evaluate("()=>{for(const label of Object.values(sectionMiddle.labels))label.budget.reverse();render()}")
    assert before==p.locator("#middleRows tbody tr td:nth-child(2)").all_text_contents()
    assert not errors,errors
    browser.close()
print("PASS section viewer, 420 settings at two widths")
