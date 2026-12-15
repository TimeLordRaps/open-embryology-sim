import os
from pathlib import Path
import json,statistics
from playwright.sync_api import sync_playwright
root=Path(__file__).parent.parent
data=json.loads((root/"src/allocation_repeat.json").read_text())
with sync_playwright() as p:
    browser=p.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":844})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto((root/"pages/allocation_repeat.html").resolve().as_uri())
    def rows(name):
        return page.locator("#"+name+" tr").evaluate_all("rs=>rs.map(r=>Array.from(r.cells,x=>x.textContent))")
    summary=rows("summary")
    assert len(summary)==7
    flags0=None
    for i,shift in enumerate(data["shifts"]):
        page.select_option("#shift",value=str(shift))
        group=[r for r in data["rows"] if r["shift"]==shift]
        detail=rows("detail")
        assert len(group)==len(detail)==80
        failed={k for k,r in enumerate(group) if r["hits"]<820}
        assert summary[i][:2]==[str(shift),str(len(failed))]
        for j,key in enumerate(["predicted","second","shared"]):
            flags=set()
            for k,r in enumerate(group):
                assert r["shared"]==[v+shift for v in r["second"]]
                score=abs(statistics.median(x-y for x,y in zip(r["observed"],r[key])))
                if score>3:
                    flags.add(k)
                assert detail[k][2+j].endswith("UNKNOWN" if score>3 else "Unflagged")
                assert detail[k][5]==str(r["hits"])+" / 1024"
            assert summary[i][2+j]==f"{len(failed-flags)} / {len(flags-failed)}"
            if key=="shared":
                if flags0 is None:
                    flags0=flags
                assert flags==flags0
    assert not errors,errors
    browser.close()
    print("All 560 rows, 1680 screen decisions and shared-shift cancellation passed")
