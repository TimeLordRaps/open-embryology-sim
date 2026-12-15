import os
import json,statistics
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_abstain.json").read_text())
assert len(data["rows"])==800
def score(r):
    return abs(statistics.median(x-y for x,y in zip(r["observed"],r["predicted"])))
for r in data["rows"]:
    assert score(r)==r["decision"]["score"]
    assert r["decision"]["status"]==("UNKNOWN" if score(r)>3 else "UNFLAGGED")
with sync_playwright() as p:
    browser=p.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"pages/allocation_abstain.html").resolve().as_uri())
    def rows(name):
        return page.locator("#"+name+" tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    for threshold in [3,0,4.5,12,3]:
        if threshold==3:
            page.click("#reset")
        else:
            page.fill("#cut",str(threshold))
        table=rows("summary")
        assert len(table)==10
        for i,s in enumerate(data["summary"]):
            group=[r for r in data["rows"] if r["offset"]==s["offset"]]
            assert len(group)==80
            fail={j for j,r in enumerate(group) if r["hits"]<820}
            flag={j for j,r in enumerate(group) if score(r)>threshold}
            assert list(map(int,table[i][1:]))==[len(fail),len(flag),len(fail-flag),len(flag-fail),80-len(flag)]
            if threshold==3:
                assert (s["failed"],s["missed"],s["falseAlarms"])==(len(fail),len(fail-flag),len(flag-fail))
            page.select_option("#choice",index=i)
            detail=rows("detail")
            assert len(detail)==80
            for j,row in enumerate(detail):
                assert row[3]==("UNKNOWN" if j in flag else "Unflagged")
                assert row[4]==str(group[j]["hits"])+" / 1024"
                assert (row[5]=="Missed failure")==(j in fail-flag)
    assert not errors,errors
    browser.close()
    print("All 800 decisions matched at four thresholds and after reset")
