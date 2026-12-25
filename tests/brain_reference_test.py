"""Live source comparison and rendered physical scale regression."""
import os
from pathlib import Path
from urllib.request import urlopen
import hashlib
import math
import re
import fitz
from playwright.sync_api import sync_playwright

source = "https://link.springer.com/content/pdf/10.1007/s00429-016-1342-6.pdf"
with urlopen(source, timeout=45) as response:
    data = response.read()
print("Source digest", hashlib.sha256(data).hexdigest())
with fitz.open(stream=data, filetype="pdf") as doc:
    text = "\n".join(page.get_text() for page in doc)
block = text.split("Average volume (cm3)")[1].split("Relative growth rate")[0]
rows = re.findall(r"At (\d+) GW\s+" + r"(\d+\.\d+)\s+"*5, block)
assert [r[0] for r in rows] == ["22","26","30","34","38"]
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport={"width":390,"height":900})
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(Path("pages/serial_growth.html").resolve().as_uri())
    result=page.locator("#brainResult")
    for age,*values in rows:
        page.select_option("#referenceAge",age)
        for i,value in enumerate(values):
            page.select_option("#brainPart",index=i)
            volume,diameter=map(float,re.findall(r"\d+\.\d+",result.inner_text()))
            assert volume==float(value)
            assert abs(math.pi*diameter**3/6000-volume)<.001*volume
            span=page.evaluate("""()=>{
              const row=document.querySelector('#brainView').getContext('2d').getImageData(0,152,640,1);
              return row.data.filter((v,i)=>i%4===3&&v>0).length;
            }""")
            assert abs(span-3*diameter)<1.1
    page.select_option("#referenceAge","follow")
    for week in [30,32,34,36,38,40]:
        page.locator("#future").fill(str(week))
        known=week in [30,34,38]
        assert page.locator("#brainView").is_visible()==known
        assert ("UNKNOWN" in result.inner_text())!=known
        if known:
            assert next(r[-1] for r in rows if r[0]==str(week)) in result.inner_text()
    page.select_option("#referenceAge","30")
    before=result.inner_text()
    page.locator("#heightRatio").fill("60")
    page.locator("#week28").fill("-2")
    page.locator("#future").fill("34")
    assert result.inner_text()==before
    assert not errors,errors
    browser.close()
print("PASS 25 source averages and projected diameters, six week transitions, fixed reference isolation")
