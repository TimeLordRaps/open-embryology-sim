"""Check selected cut faces by evaluating the inverse rotation at each pixel."""
import os
from pathlib import Path
import base64,math,re
import numpy as np
from playwright.sync_api import sync_playwright

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={'width':1120,'height':850})
    p.goto((Path(__file__).parent.parent/'pages/anatomy.html').resolve().as_uri())
    p.select_option('#part','6')
    p.check('#followSection')
    assert p.is_disabled('#cut')
    y,x=np.indices((600,640))
    for part,progress,angle in [(6,65,0),(6,0,56),(6,100,-71),(9,38,135),(1,71,90),(13,80,-44)]:
        p.select_option('#part',str(part))
        p.locator('#time').fill(str(progress))
        p.locator('#angle').fill(str(angle))
        shape=p.evaluate('([t,i])=>regions(t/100)[i]',[progress,part])
        a,b,c=(shape[k] for k in 'abc')
        s=math.sin(math.radians(angle))
        co=math.cos(math.radians(angle))
        plane=co*shape['z']-s*shape['x']
        dx=(x-320)*co-plane*s-shape['x']
        dz=(x-320)*s+plane*co-shape['z']
        inside=(dx/a)**2+((y-300-shape['y'])/b)**2+(dz/c)**2<1-1e-10
        raw=p.locator('#model canvas').first.evaluate("""c=>{
          let s='';for(const v of c.getContext('2d').getImageData(0,0,640,600).data)s+=String.fromCharCode(v);
          return btoa(s);
        }""")
        rgba=np.frombuffer(base64.b64decode(raw),np.uint8).reshape(600,640,4)
        assert np.all(rgba[inside]==[66,146,135,255]),(part,angle)
        area,volume,percent=map(float,re.findall(r'[0-9]+[.][0-9]',p.inner_text('#sectionMeasure')))
        assert abs(area-inside.sum())<max(15,.012*area)
        assert percent==50 and abs(volume-2*math.pi*a*b*c/3)<.051
    p.uncheck('#followSection')
    p.select_option('#part','6')
    p.locator('#angle').fill('0')
    # Integrate measured areas with Simpson's rule across the full heart at progression 100.
    p.locator('#time').fill('100')
    sections=[]
    for cut in range(43,58):
        p.locator('#cut').fill(str(cut))
        sections.append(list(map(float,re.findall(r'[0-9]+[.][0-9]',p.inner_text('#sectionMeasure')))))
    assert sections[0][2]==100 and sections[-1][2]==0
    for i in range(0,14,2):
        integral=5*(sections[i][0]+4*sections[i+1][0]+sections[i+2][0])/3
        assert abs(integral-(sections[i][1]-sections[i+2][1]))<.61
    p.check('#followSection')
    p.click('#reset')
    assert p.is_enabled('#cut') and not p.is_checked('#followSection')
    assert p.input_value('#cut')=='0'
    browser.close()
print('PASS six selected cut faces, seven integrated volume changes and reset')
