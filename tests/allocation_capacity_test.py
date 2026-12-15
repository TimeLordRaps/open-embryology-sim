import os
from pathlib import Path
import json,statistics
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_capacity.json").read_text())
def score(r,key):
    return abs(statistics.median(x-y for x,y in zip(r["observed"],r[key])))
assert len(data["results"])==252 and len(data["groups"])==70
for result in data["results"]:
    groups=[g for g in data["groups"] if g["shift"]==result["shift"]]
    used=misses=alarms=0
    for i,g in enumerate(groups):
        cases=g["rows"]
        ranked=[j for j,c in enumerate(cases) if score(c,"predicted")<=3]
        if result["policy"]=="nearest":
            ranked.sort(key=lambda j:-score(cases[j],"predicted"))
        chosen=ranked[:result["budget"]]
        assert chosen==result["selected"][i]
        used+=len(chosen)
        for j,c in enumerate(cases):
            flag=score(c,"predicted")>3 or (j in chosen and score(c,result["mode"])>3)
            misses+=not flag and c["hits"]<820
            alarms+=flag and c["hits"]>=820
    assert [used,misses,alarms]==[result[k] for k in ("used","misses","alarms")]
print("252 budget, policy, shift and error combinations matched")
with sync_playwright() as p:
    browser=p.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"pages/allocation_capacity.html").resolve().as_uri())
    def rows(name):
        return page.locator("#"+name+" tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    for policy in ["nearest","order"]:
        page.select_option("#policy",policy)
        for b in range(9):
            page.fill("#budget",str(b))
            table=rows("summary")
            assert len(table)==7
            for shift,row in zip(data["shifts"],table):
                def find(mode,budget=b):
                    return next(r for r in data["results"] if (r["mode"],r["policy"],r["budget"],r["shift"])==(mode,policy,budget,shift))
                assert row[2]==str(find("shared")["used"])+" / "+str(b*10)
                for cell,r in zip(row[3:],[find("shared",0),find("separate"),find("shared")]):
                    assert cell==str(r["misses"])+" / "+str(r["alarms"])
    page.fill("#budget","2")
    page.select_option("#policy","nearest")
    for shift in data["shifts"]:
        page.select_option("#shift",str(shift))
        for i,g in enumerate(g for g in data["groups"] if g["shift"]==shift):
            page.select_option("#batch",str(i))
            detail=rows("detail")
            assert len(detail)==8
            for row,r in zip(detail,g["rows"]):
                assert row[0]==r["name"]
                for j,key in enumerate(["separate","shared"]):
                    flag=score(r,"predicted")>3 or (row[2]!="—" and score(r,key)>3)
                    assert row[3+j]==("UNKNOWN" if flag else "Unflagged")
    assert not errors,errors
    browser.close()
    print("All 18 budget and priority views plus 560 individual rows passed")
