import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from tempfile import TemporaryDirectory
from pathlib import Path
from playwright.sync_api import sync_playwright
from label_stack import pack
import tifffile
import numpy as np
import sys,os

with TemporaryDirectory() as folder, sync_playwright() as driver:
    root=Path(folder)
    src=root/"synthetic.tif"
    dest=root/"test.oes"
    z,y,x=np.indices((40,64,80))
    labels=np.zeros(x.shape,dtype=np.uint16)
    labels[((x-40)/30)**2+((y-32)/24)**2+((z-20)/16)**2<1]=301
    labels[10:16,24:40,30:50]=7
    tifffile.imwrite(src,labels,photometric="minisblack")
    pack(src,dest)
    assert np.array_equal(np.fromfile(dest,dtype="<u2",offset=48).reshape(labels.shape),labels)
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport={"width":1060,"height":800})
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.goto(Path("pages/anatomy.html").resolve().as_uri())
    import hashlib,json
    p.click("#play")
    p.click("#reconstruct")
    assert p.is_hidden("#model") and p.text_content("#play")=="Play"
    p.set_input_files("#file",dest)
    p.select_option("#label","301",timeout=3000)
    assert p.is_visible("#surface canvas")

    p.click('#sectionTrial summary')
    p.locator('#sampleBudget').fill('4')
    p.check('#stackEnabled')
    for axis,n in enumerate((80,64,40)):
        p.select_option('#sampleAxis',str(axis))
        p.locator('#sampleStart').fill(str(n-1))
        expected=sorted((n-1+j*n//4)%n for j in range(4))
        profile=(labels==301).sum(axis=tuple(i for i in range(3) if i!=2-axis))
        choices=p.locator('#stackJump option').all_text_contents()[1:]
        assert choices==[f'{"XYZ"[axis]} {j} · {profile[j]} cells' for j in expected],choices
        p.select_option('#stackJump',str(expected[1]))
        assert 'cursor '+str(expected[1]) in p.inner_text('#sampleNext')
        a=p.locator('#stackCanvas').evaluate('c=>c.toDataURL()')
        p.locator('#stackTilt').fill('35')
        assert a!=p.locator('#stackCanvas').evaluate('c=>c.toDataURL()')
        p.locator('#stackTilt').fill('58')
    p.locator('#stackPanel').screenshot()
    p.select_option('#label','7')
    p.locator('#sampleBudget').fill('40')
    assert '13–24' in p.inner_text('#stackStatus')
    p.click('#stackPage')
    assert '25–36' in p.inner_text('#stackStatus'),p.inner_text('#stackStatus')
    p.set_viewport_size(dict(width=390,height=850))
    assert p.evaluate('document.documentElement.scrollWidth<=390')
    p.uncheck('#stackEnabled')
    assert p.is_hidden('#stackPanel')
    assert not errors,errors
    browser.close()
print('PASS sampled stack')
