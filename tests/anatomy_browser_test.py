import os
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":1120,"height":820})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/research.html").resolve().as_uri())
    p.click('a[href="anatomy.html"]')
    # The click starts the navigation; anatomy.js draws the canvas while the page loads. Read it
    # only once anatomy.html has loaded (the page needs no data/derived/ file for this canvas).
    p.wait_for_url("**/anatomy.html")
    p.wait_for_load_state("load")
    if len(sys.argv)>1:
        p.screenshot(path=sys.argv[1])
    def pixels():
        return p.evaluate("document.querySelector('canvas').getContext('2d').getImageData(0,0,640,600).data.reduce((n,x,i)=>n+(i%4===3&&x>0),0)")
    initial=pixels()
    assert initial>20000
    p.select_option("#part","6")
    p.check("#solo")
    assert 1000<pixels()<initial
    p.locator("#angle").press("End")
    p.locator("#cut").press("End")
    assert pixels()==0
    p.click("#reset")
    assert pixels()==initial
    p.locator("#time").press("Home")
    assert pixels()<initial
    p.click("#play")
    import re
    p.locator("#phase").filter(has_text=re.compile(r"^(?:[2-9]|[1-9][0-9]|100)%$")).wait_for(timeout=3000)
    assert int(p.input_value("#time"))>1
    p.click("#play")
    p.set_viewport_size({"width":390,"height":844})
    assert p.evaluate("document.documentElement.scrollWidth<=390")
    assert not errors,errors
    print("PASS",initial)
    browser.close()
