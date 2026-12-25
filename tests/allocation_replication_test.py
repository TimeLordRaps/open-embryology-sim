import os
from pathlib import Path
import json
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_replication.json").read_text())
with sync_playwright() as p:
    browser=p.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"pages/allocation_replication.html").resolve().as_uri())
    def rows(name):
        return page.locator("#"+name+" tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    summary=rows("summary")
    assert len(summary)==13
    for k,s in enumerate(data["summary"]):
        page.select_option("#choice",index=k)
        detail=rows("detail")
        assert len(detail)==120
        assert summary[k][1:3]==[str(s[key])+" / 120" for key in ["symmetric","passed"]]
        assert abs(float(summary[k][3][:-1])-100*s["coverage"])<.00501
        assert abs(float(summary[k][5])-s["width"])<.00551
        for row,c in zip(detail,sorted(data["cases"],key=lambda r:r["scans"][k]["buffered"]["hits"])):
            assert row[:3]==[str(c["block"]),str(c["batch"]),c["name"]]
            count=c["scans"][k]["buffered"]["hits"]
            assert abs(float(row[4][:-1])-100*count/1024)<.00501
            assert row[6]==("Reached" if count>=820 else "Below")
    assert not errors,errors
    print("13 summary rows and 1560 case rows matched")
    browser.close()
