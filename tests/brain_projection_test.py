from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,sys
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":1000,"height":980})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/serial_growth.html").resolve().as_uri())
    require_panel("brain_atlas.js","Fetal brain atlas panel")  # the panel stays off without its CHN files
    p.locator("details:has(#trendRows) summary").click()
    p.select_option("#trendAhead","4")
    p.select_option("#trendStart","34")
    p.select_option("#trendModel","capped")
    assert p.locator("#cloudCode option").count()==84
    summary=p.inner_text("#cloudReadout")
    rows=p.locator("#trendRows tr").evaluate_all("rs=>rs.map(r=>[r.cells[0].textContent,Number(r.cells[5].textContent)])")
    code,error=max(rows,key=lambda r:r[1])
    assert summary.startswith(f"Region {code} · Three-dimensional error {error:.2f}") and "90%" in summary
    assert p.evaluate("""()=>[[1,2,3],[7,-3,-11]].every(v=>{
        const a=projectCentre(v,0,0),b=projectCentre(v,Math.PI/2,0);
        return a[0]===v[0]&&a[1]===-v[2]&&Math.abs(b[0]+v[1])<1e-10&&
            Math.abs(Math.hypot(...projectCentre(v,.43,-.71))-Math.hypot(...v))<1e-10;
    })""")
    def frame():
        return p.locator("#centreCloud").screenshot(type="jpeg",quality=75)
    original=frame()
    if "--preview" in sys.argv:
        print(base64.b64encode(original).decode())
    p.locator("#cloudYaw").fill("90")
    p.locator("#cloudPitch").fill("0")
    assert original!=frame() and summary==p.inner_text("#cloudReadout")
    p.locator("#centreCloud").click(position={"x":50,"y":50})
    assert summary!=p.inner_text("#cloudReadout")
    p.select_option("#cloudCode",index=20)
    assert summary!=p.inner_text("#cloudReadout")
    p.click("#cloudWorst")
    assert summary==p.inner_text("#cloudReadout")
    p.select_option("#trendStart","26")
    assert "UNKNOWN" in p.inner_text("#cloudReadout")
    p.evaluate("delete brainCentres[30].centres[1]")
    p.select_option("#trendStart","26")
    assert p.is_hidden("#cloudPanel") and not p.locator("#cloudCode option").count()
    assert not errors,errors
    browser.close()
