import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from _derived_panel import require_panel  # the data/derived/ files a panel needs: SKIP when not built
# Both panels stay off without their data/derived/ files: check them before the three atlas downloads.
require_panel('stage_view.js','Atlas viewer catalogue')
require_panel('contact_lens.js','Tracer exception catalogue')
from atlas_boundary import ROOT,fetch
from atlas_6524 import read
from playwright.sync_api import sync_playwright
import os
files=[dict(name=str(i)+'.am',mimeType='application/octet-stream',buffer=raw) for i,raw in enumerate(
    [fetch('CS23-9226','am'),read('am'),fetch('CS13-836','am')])]
print('Loaded inputs',flush=True)
with sync_playwright() as driver:
    # Keep repeated canvas readbacks on the same software rasterization path.
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,args=['--disable-accelerated-2d-canvas'])
    p=browser.new_page(viewport=dict(width=1100,height=880))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/anatomy.html').as_uri())
    p.click('#compare')
    p.click('a[href="stage_view.html"]')
    p.set_input_files('#files',files)
    p.wait_for_function("()=>/matched|unavailable/.test(document.querySelector('#status').textContent)",timeout=420000)
    print(p.inner_text('#status'),errors,flush=True)
    assert p.is_visible('#view')
    p.click('#lens > summary')
    def ready():
        p.wait_for_function("()=>document.querySelector('#lensInfo').textContent.startsWith('Face ')",timeout=90000)
        print(p.inner_text('#lensInfo'),p.inner_text('#lensCount'),errors,flush=True)
    ready()
    def registered():
        assert p.is_checked('#lensAligned'),p.inner_text('#lensStages')
        report=p.inner_text('#lensStages')
        assert report.count('Centre gaps')==2 and 'shift · unknown' not in report,report
    registered()
    def audit():
        p.click('#lensAudit > summary')
        p.wait_for_function("()=>document.querySelectorAll('#lensAudit h4').length===3 && document.querySelectorAll('#lensAudit > div > p').length===6")
        print(p.inner_text('#lensAudit'),flush=True)
        assert p.locator('#lensAudit > div > details > div').count()==48
        if os.getenv('LENS_PREVIEW'): p.locator('#lensAudit').screenshot(path=os.environ['LENS_PREVIEW']+'.audit.png')
        p.click('#lensAudit > summary')
    audit()
    def previews():
        return p.eval_on_selector_all('#lensStages canvas','a=>a.map(c=>c.toDataURL())')
    aligned=previews()
    p.uncheck('#lensAligned')
    assert aligned!=previews()
    p.check('#lensAligned')
    assert aligned==previews()
    if os.getenv('LENS_PREVIEW'): p.locator('#lens').screenshot(path=os.environ['LENS_PREVIEW'])
    c=p.locator('#lensCanvas')
    before=c.screenshot()
    c.press('ArrowLeft')
    assert before!=c.screenshot()
    p.click('#lensNext')
    p.wait_for_function("()=>document.querySelector('#lensCount').textContent.startsWith('2 of ')")
    p.click('#lensFocus')
    p.select_option('#lensMode','contact')
    for i in range(5):
        p.select_option('#lensCase',str(i))
        ready()
        for key in ['centres','edges','table']:
            p.select_option('#lensPitch',key)
            p.wait_for_function("()=>document.querySelector('#lensCount').textContent==='1 of '+contactReplay[+document.querySelector('#lensCase').value].cases[document.querySelector('#lensPitch').value].outside.length")
            registered()
            p.click('#lensCompute')
            assert p.is_visible('#lensHistory'),p.inner_text('#lensMessage')
            assert p.is_visible('#lensField')
            p.locator('#lensTime').press('End')
            p.wait_for_function("()=>document.querySelector('#lensTag').textContent.includes('5.0 seconds')")
            assert p.is_disabled('#lensMode') and p.is_disabled('#lensFocus')
            assert p.is_visible('#lensLocator')
            assert 'Receiver at ' in p.inner_text('#lensBounds')
            locator=p.eval_on_selector('#lensMap','c=>c.toDataURL()')
            volume_end=c.screenshot()
            end=p.eval_on_selector('#lensSlices','c=>c.toDataURL()')
            assert p.inner_text('#lensValue').startswith('5.0 seconds')
            p.locator('#lensTime').press('Home')
            p.wait_for_function("()=>document.querySelector('#lensTag').textContent.includes('0.0 seconds')")
            assert volume_end!=c.screenshot()
            assert locator==p.eval_on_selector('#lensMap','c=>c.toDataURL()')
            assert end!=p.eval_on_selector('#lensSlices','c=>c.toDataURL()')
            assert '0.00000000 to 0.00000000' in p.inner_text('#lensValue')
            p.locator('#lensTime').press('ArrowRight')
            assert p.inner_text('#lensValue').startswith('0.1 seconds')
    p.locator('#lensTime').press('End')
    p.locator('#lensCut').press('Home')
    p.wait_for_function("()=>document.querySelector('#lensTag').textContent.includes('· 1 of 33')")
    p.locator('#lensCut').press('End')
    c.press('ArrowLeft')
    p.wait_for_function("v=>document.querySelector('#lensMap').toDataURL()!==v",arg=locator)
    assert volume_end!=c.screenshot()
    if os.getenv('LENS_PREVIEW'): p.locator('#lens').screenshot(path=os.environ['LENS_PREVIEW'])
    def pixels():
        return c.evaluate("canvas=>canvas.toDataURL()")
    before_zoom=pixels()
    evidence=p.inner_text('#lensValue'),p.inner_text('#lensBounds')
    views=[]
    for button,tag in [('Wide','Atlas'),('Pair','Tissue pair'),('Near','Local volume')]:
        p.click('#lens'+button)
        p.wait_for_function("tag=>document.querySelector('#lensTag').textContent.startsWith(tag)",arg=tag)
        views.append(pixels())
        assert evidence==(p.inner_text('#lensValue'),p.inner_text('#lensBounds'))
        if os.getenv('LENS_PREVIEW'): p.locator('#lens').screenshot(path=os.environ['LENS_PREVIEW']+'.'+button+'.png')
    assert len(set(views))==3
    assert views[-1]==before_zoom
    p.locator('#lensZoom').press('ArrowLeft')
    p.wait_for_function("()=>document.querySelector('#lensTag').textContent.startsWith('Linked view')")
    assert pixels()!=before_zoom
    p.click('#lensReset')
    p.wait_for_function("()=>document.querySelector('#lensTag').textContent.startsWith('Local volume')")
    p.uncheck('#lensVolume')
    p.wait_for_function("()=>document.querySelector('#lensTag').textContent.startsWith('Carnegie')")
    assert p.is_hidden('#lensLocator')
    assert p.is_enabled('#lensMode') and p.is_enabled('#lensFocus')
    cards=p.locator('#lensStages button')
    assert cards.count()==3
    print(p.inner_text('#lensStages'),flush=True)
    assert cards.nth(2).is_disabled()
    for stage,src in [(0,'Heart lumen'),(1,'Myocardium'),(2,'Myocardium')]:
        cards.nth(stage).click()
        ready()
        assert cards.nth(stage).is_disabled()
        assert src in p.inner_text('#lensSource')
        assert p.is_hidden('#lensHistory')
    p.select_option('#lensCase','0')
    ready()
    assert cards.nth(1).is_disabled() and 'No matching' in cards.nth(1).inner_text()
    cards.nth(2).click()
    ready()
    assert 'Neural tube' in p.inner_text('#lensSource')
    audit()
    p.set_viewport_size(dict(width=390,height=840))
    print(p.eval_on_selector('#lens','e=>[e.scrollWidth,e.clientWidth]'),errors)
    assert p.eval_on_selector("#lens","e=>e.scrollWidth<=e.clientWidth")
    assert not errors
    browser.close()

