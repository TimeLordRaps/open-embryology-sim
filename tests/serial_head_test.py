"""Independent pixel, perimeter and volume checks on fictional forecasts."""
import os
from pathlib import Path
import math
import re
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser = driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"), headless=True)
    page = browser.new_page(viewport={"width": 390, "height": 900})
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(Path("pages/serial_growth.html").resolve().as_uri())
    page.select_option("#scale","size")
    pixel_span = """()=>{
      const context=document.getElementById('headView').getContext('2d');
      const data=context.getImageData(0,290,640,1).data;
      return data.filter((v,i)=>i%4===3 && v>0).length;
    }"""
    for metric in ["Head circumference","Biparietal diameter","Occipitofrontal diameter"]:
        page.select_option("#metric",metric)
        for row in page.locator("#sizes tr").all():
            week, mid, low, high = row.locator("td").all_text_contents()
            page.locator("#future").fill(week)
            for index, target in enumerate([low,mid,high]):
                page.select_option("#branch",str(index))
                text=page.locator("#headValues").inner_text()
                w,l,h,c,v=map(float,re.findall(r"[0-9]+[.][0-9]+",text))
                assert {"Head circumference":c,"Biparietal diameter":w,"Occipitofrontal diameter":l}[metric]==float(target)
                # Sum chords of a dense polygon independently of arc quadrature.
                perimeter=0
                last=(l/2,0)
                for j in range(1,4097):
                    t=math.tau*j/4096
                    point=(l*math.cos(t)/2,w*math.sin(t)/2)
                    perimeter+=math.dist(point,last)
                    last=point
                assert abs(perimeter-c)<.22
                assert abs(math.pi*w*l*h/6000-v)<1.5
                for angle, diameter in [(0,l),(90,w)]:
                    page.locator("#headAngle").fill(str(angle))
                    assert abs(page.evaluate(pixel_span)-3*diameter)<4
            page.locator("#heightRatio").fill("60")
            short=page.locator("#headValues").inner_text()
            page.locator("#heightRatio").fill("140")
            tall=page.locator("#headValues").inner_text()
            assert short.split("Equator")[1].split("(")[0]==tall.split("Equator")[1].split("(")[0]
            assert abs(float(tall.split()[-3])/float(short.split()[-3])-14/6)<.003
            page.locator("#heightRatio").fill("100")
    for week, score in [(18,-2),(23,2),(28,2)]:
        page.locator(f"#week{week}").fill(str(score))
    assert "UNKNOWN" in page.locator("#headValues").inner_text()
    assert page.evaluate(pixel_span)==0
    page.select_option("#metric","Femur length")
    assert page.locator("#headLab").is_hidden()
    assert not errors, errors
    browser.close()
print("PASS 54 forecast solids, 108 projected spans, height sensitivity, abstention")
