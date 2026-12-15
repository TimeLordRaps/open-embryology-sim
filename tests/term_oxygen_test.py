import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from decimal import Decimal

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/pregnancy.html").resolve().as_uri())
    p.get_by_role("link",name="Oxygen uptake at term").click()
    assert p.inner_text("#uptake")=="0.26800"
    assert p.locator("section a").count()==3
    for index,mean in enumerate((.25,.29)):
        points=p.locator("polyline").nth(index).get_attribute("points").split()
        assert len(points)==201
        for q,point in enumerate(points,50):
            x,y=map(float,point.split(","))
            assert x==64+2*(q-50)
            assert abs(q*(274-y)/40000-mean)<1e-14
    for flow,diff in [(50,0),(250,6),(125,2),(145,2),(134,1.87)]:
        p.fill("#flow",str(flow))
        p.fill("#difference",str(diff))
        assert Decimal(p.inner_text("#uptake"))==Decimal(flow)*Decimal(str(diff))/1000
        assert float(p.locator("circle").get_attribute("cx"))==64+2*(flow-50)
        assert abs(float(p.locator("circle").get_attribute("cy"))-(274-40*diff))<1e-10
    assert p.evaluate("contentAt(0,.25)===null && contentAt(-1,.25)===null")
    assert p.evaluate("()=>{try{termUptake(NaN,2);return false}catch{return true}}")
    p.click("#reset")
    assert p.inner_text("#uptake")=="0.26800"
    for width in (1200,390,320):
        p.set_viewport_size({"width":width,"height":850})
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
    assert not errors,errors
    browser.close()
print("PASS timeline navigation, 402 curve points, unit conversion, controls, invalid inputs and viewport widths")
