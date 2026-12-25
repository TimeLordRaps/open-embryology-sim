import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright

root=Path(__file__).parent.parent
data=json.loads((root/"src/gestation_flow_data.js").read_text().partition("=")[2].strip().removesuffix(";"))
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda error:errors.append(str(error)))
    for origin in ("pages/pregnancy.html","pages/term_oxygen.html"):
        p.goto((root/origin).as_uri())
        p.get_by_text("Umbilical flow by week").click()
        assert p.inner_text("#total")=="155.7"
    for week in range(19,35):
        p.fill("#week",str(week))
        for i,key in enumerate(("total","specific")):
            row=data[i][week-19]
            assert row[0]==week and float(p.inner_text("#"+key))==row[3]
            text=p.inner_text("#"+key+"Band")
            if not i and week>=33:
                assert "withheld" in text and str(row[4]) in text and str(row[5]) in text
            else:
                assert f"{row[2]:.1f}–{row[4]:.1f}" in text
            graph=p.locator("svg").nth(i)
            assert graph.locator("polygon").count()==(15 if i else 13)
            dot=graph.locator('circle[r="6"]')
            assert float(dot.get_attribute("cx"))==57+24*(week-19)
            assert abs(float(dot.get_attribute("cy"))-(204-180*row[3]/(200 if i else 300)))<1e-9
        if week not in (20,24,28,32):
            assert "unavailable" in p.inner_text("#selectedMatch")
    from decimal import Decimal
    from statistics import median
    external=derived_json('gestation_flow_comparison.js')
    japanese=[Decimal(str(data[1][row[0]-19][3])) for row in external]
    fixed=median(japanese)
    assert str(fixed) in p.inner_text("#baseline")
    for j in (1,2):
        actual=[Decimal(str(row[j])) for row in external]
        weekly=sum(abs(a-b) for a,b in zip(actual,japanese))/4
        constant=sum(abs(a-fixed) for a in actual)/4
        cells=p.locator("#comparison tr").nth(j-1).locator("td").all_inner_texts()
        assert [Decimal(x) for x in cells[1:3]]==[weekly,constant]
        assert cells[3]==("Weekly" if weekly<constant else "Fixed")
        print(cells)
    graph=p.locator("svg").nth(1)
    assert graph.locator("path").count()==graph.locator("rect").count()==4
    for index,(week,italy,norway,low,high) in enumerate(external):
        p.get_by_role("button",name="Week "+str(week)).click()
        assert int(p.input_value("#week"))==week
        text=p.inner_text("#selectedMatch")
        assert f"Italy {italy:.1f}" in text and f"Norway {norway:.1f} ({low:.1f}–{high:.1f})" in text
        assert abs(float(graph.locator("rect").nth(index).get_attribute("y"))-(199-.9*norway))<1e-10
    assert p.evaluate("compareFlow(gestationFlowData[1],flowComparisonData.slice(1))===null")
    assert p.evaluate("compareFlow(gestationFlowData[1],[...flowComparisonData].reverse())===null")
    assert p.evaluate("()=>{const rows=structuredClone(flowComparisonData);rows[0][3]=999;return compareFlow(gestationFlowData[1],rows)===null}")
    print(p.inner_text("#change"))
    assert p.evaluate("[18,20.2,35].every(w=>flowWeek(gestationFlowData[0],w)===null)")
    for j,country in enumerate(("italy","norway"),1):
        p.select_option("#studyChoice",country)
        expected={4:[],8:[],12:[]}
        for start in range(3):
            p.select_option("#startWeek",str(external[start][0]))
            lines=p.locator("#forecastRows tr")
            assert lines.count()==3-start
            held=Decimal(str(external[start][j]))
            for k in range(start+1,4):
                observed=Decimal(str(external[k][j]))
                predictions=[japanese[k],held,japanese[k]+held-japanese[start]]
                cells=lines.nth(k-start-1).locator("td").all_inner_texts()
                assert int(cells[0])==external[k][0]
                assert list(map(Decimal,cells[1:]))==predictions+[observed]
                expected[4*(k-start)].append([abs(x-observed) for x in predictions])
        for idx,(weeks,deviations) in enumerate(expected.items()):
            row=p.locator("#horizonRows tr").nth(idx)
            means=[sum(col)/len(col) for col in zip(*deviations)]
            values=row.locator("td").all_inner_texts()
            print(country,values)
            assert values[:2]==[str(weeks)+" weeks",f"{len(deviations)} / {len(deviations)}"]
            assert all(abs(Decimal(v)-m)<=Decimal("0.005") for v,m in zip(values[2:],means,strict=True))
            assert row.locator(".lowest").all_inner_texts()==[values[2+means.index(min(means))]]
    for width in (1200,390,320):
        p.set_viewport_size({"width":width,"height":900})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    browser.close()
print("PASS both links, 32 weekly medians, percentile bands, invalid dates and widths")
