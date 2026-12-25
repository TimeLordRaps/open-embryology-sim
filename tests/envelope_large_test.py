"""Browser replay on the large pinned atlas with a one-second synthetic exposure."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from _derived_panel import require, require_panel  # the data/derived/ files a panel needs: SKIP when not built
# The middle-stage study panel stays off without its data/derived/ files, and the face count below is
# read from contact_replay.js: check them before the atlas download.
require_panel('middle_view.js','Middle-stage sampling study')
require(['contact_replay.js'])
from atlas_6524 import read,PINS
from atlas_tail import ROOT,load,json,sha256
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import os,sys
seconds=5 if '--five' in sys.argv else 1
raw=read('am')
g=load('src/guided_middle.js')['catalog'][PINS['am']]
# Envelope face count of specimen 6524, from the locally built replay catalogue (not redistributed).
FACES,=[r['faces'] for r in load('src/contact_replay.js') if r['specimen']=='CS18-6524']
with TemporaryDirectory(dir=ROOT) as scratch,sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,downloads_path=scratch,env={**os.environ,'TEMP':scratch,'TMP':scratch})
    p=browser.new_page(viewport=dict(width=390,height=850))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/anatomy.html').as_uri())
    p.click('#reconstruct')
    p.click('#middleStudy summary')
    p.set_input_files('#middleFile',dict(name='6524.am',mimeType='application/octet-stream',buffer=raw))
    p.locator('#middleReady').wait_for(timeout=90000)
    p.click('#middleExchange summary')
    p.select_option('#middleLabel','74')
    p.locator('#middleSeconds').fill('60')
    assert 'Reduce duration' in p.inner_text('#middleScanHint')
    p.locator('#middleSeconds').fill(str(seconds))
    p.click('#middleSurvey')
    p.locator('#middleSurveyResult button').first.wait_for(timeout=120000)
    p.click('#middleTail')
    p.locator('#middleTailResult button').first.wait_for(timeout=90000)
    print('Ready',p.inner_text('#middleScanHint'),flush=True)
    p.locator('#middleScan').evaluate('(b)=>{b.click();b.click()}')
    assert not p.inner_text('#middleScanResult')
    p.click('#middleScan')
    p.wait_for_function("()=>/unavailable|faces per spacing/.test(document.querySelector('#middleScanResult').textContent)",timeout=480000)
    print(p.inner_text('#middleScanResult')[:700],flush=True)
    assert p.locator('#middleScanResult section').count()==3
    links=p.locator('#middleScanResult button')
    if links.count():links.last.click()
    with p.expect_download() as ev:p.click('#middleSave')
    report=json.loads(ev.value.path().read_text())
    t=report['tracer']
    s=t['scan']
    assert report['input']==PINS['am'] and report['dimensions']==g['dims']
    assert s['selected']==74 and s['faces']==FACES and s['params']['seconds']==seconds
    assert s['depthScan']['slabs']>1 and s['depthScan']['peakLabelBytes']<=128*1024**2
    for k,c in s['cases'].items():
        assert sum(c['counts'])==s['faces']
        assert all(1<=item['face']<=s['faces'] for item in c['outside']+c['ambiguous'])
    if links.count():assert links.last.inner_text().startswith("Face "+str(t['local']['crop']['contact']['face'])+" ")
    print(s['depthScan'],flush=True)
    p.click('#middleClear')
    assert p.is_disabled('#middleScan') and not p.inner_text('#middleScanResult') and not errors,errors
    browser.close()
files=['src/envelope_view.js','src/envelope_scan.js','tests/envelope_large_test.py','src/middle_view.js','src/middle_components.js','src/middle_index.js']
out=dict(input=PINS['am'],dims=g['dims'],scan=s,files={f:sha256((ROOT/f).read_bytes()).hexdigest() for f in files})
path=ROOT/('envelope_large_five.json' if seconds==5 else 'envelope_large.json')
text=json.dumps(out,sort_keys=True,indent=1)+'\n'
if path.exists():
    if path.read_text()!=text:raise ValueError('Evidence changed')
else:
    with path.open('x',newline='\n') as f:f.write(text)
print('PASS 6524 scan')
