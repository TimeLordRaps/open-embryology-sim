"""Exercise unequal viewing scales and hits without changing source samples."""
import os
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright

dims=[20,16,10]
grid=np.ones(dims[::-1],dtype='<u2')
grid[2:6,3:9,4:14]=2
raw=b'OES1'+np.array(dims,dtype='<u4').tobytes()+bytes(32)+grid.tobytes()
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    for page,selector in [('anatomy.html','#sections'),('label_stack.html','main')]:
        p=browser.new_page(viewport={'width':1120,'height':880})
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto((Path(__file__).resolve().parent.parent/"pages"/page).as_uri())
        if page=='anatomy.html':
            p.click('#reconstruct')
        p.set_input_files('#file',dict(name='test.oes',mimeType='application/octet-stream',buffer=raw))
        p.select_option('#label','2',timeout=4000)
        p.click('#surface summary')
        images=p.locator(selector+' canvas').all()
        assert len(images)==3
        def snapshots():
            return [c.evaluate('c=>c.toDataURL()') for c in images]
        saved=snapshots()
        pitch=[2,3,7]
        for field,value in zip(p.locator('#surface input[type=number]').all(),pitch,strict=True):
            field.fill(str(value))
        p.fill('#surface input[type=text]','synthetic proportions')
        assert saved==snapshots()
        for width in (1120,390):
            p.set_viewport_size({'width':width,'height':880})
            for k,(a,b) in enumerate([(0,1),(0,2),(1,2)]):
                canvas=images[k]
                box=canvas.bounding_box()
                expected=dims[a]*pitch[a]/(dims[b]*pitch[b])
                assert abs(box['width']/box['height']-expected)<.001,(box,expected)
                i,j=(3,6) if width==1120 else (12,2)
                canvas.click(position={'x':box['width']*(i+.5)/dims[a],'y':box['height']*(j+.5)/dims[b]})
                pos=[int(x.input_value()) for x in p.locator(selector+' input[type=range]').all()][::-1]
                assert (pos[a],pos[b])==(i,j),pos
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        saved=snapshots()
        p.fill('#surface input[type=text]','')
        assert saved==snapshots()
        for canvas in images:
            assert canvas.evaluate('c=>getComputedStyle(c).objectFit')=='contain'
        assert not errors,errors
        p.close()
        print(page,'PASS')
    browser.close()
