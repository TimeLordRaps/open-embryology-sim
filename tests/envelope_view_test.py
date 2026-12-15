"""Exercise the browser scanner with real pinned inputs and exported results."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os,sys,json
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright
from atlas_tail import ROOT,PAIRS,fetch

folder=ROOT/sys.argv[1]
study=json.loads((ROOT/'atlas_tail.json').read_text())
prior=json.loads((ROOT/'envelope_scan.json').read_text())
with TemporaryDirectory(dir=ROOT) as scratch,sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,downloads_path=scratch,env={**os.environ,'TEMP':scratch,'TMP':scratch})
    p=browser.new_page(viewport=dict(width=390,height=850))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/anatomy.html').as_uri())
    p.click('#reconstruct')
    p.click('#middleStudy summary')
    def save():
        with p.expect_download() as ev:p.click('#middleSave')
        data=json.loads(ev.value.path().read_text())
        ev.value.delete()
        return data['tracer']
    for case in PAIRS:
        raw=fetch(case,'am')
        p.set_input_files('#middleFile',dict(name='same.am',mimeType='application/octet-stream',buffer=raw))
        p.locator('#middleReady').wait_for(timeout=90000)
        if not p.is_visible('#middleInterface'):p.click('#middleExchange summary')
        if case=='CS13-836':
            p.select_option('#middleLabel','32')
            p.locator('#middleSeconds').fill('60')
            assert 'Reduce duration' in p.inner_text('#middleScanHint')
        p.locator('#middleSeconds').fill('1' if case=='CS13-836' and '--five' not in sys.argv else '5')
        for j,row in enumerate(study['cases'][case]['rows']):
            p.select_option('#middleLabel',str(row['selected']))
            p.select_option('#middleInterface',str(row['edgeIndex']))
            assert p.is_disabled('#middleScan') and not p.inner_text('#middleScanResult')
            p.click('#middleSurvey')
            p.locator('#middleSurveyResult button').first.wait_for(timeout=90000)
            p.click('#middleTail')
            p.locator('#middleTailResult button').first.wait_for(timeout=90000)
            if row['stop']=='SAMPLE_LIMIT':
                assert p.is_disabled('#middleScan')
                p.click('#middleExtend')
                p.locator('#middleExtended button').first.wait_for(timeout=240000)
            before=save()
            assert 'scan' not in before
            p.locator('#middleScan').evaluate('(b)=>{b.click();b.click()}')
            assert not p.inner_text('#middleScanResult')
            p.click('#middleScan')
            p.locator('#middleScanResult section').first.wait_for(timeout=120000)
            buttons=p.locator('#middleScanResult button')
            if buttons.count():
                pick=p.locator('#middleScanResult input').first
                pick.fill('0')
                assert buttons.first.is_disabled()
                pick.fill(pick.get_attribute('max'))
                buttons.first.click()
            t=save()
            for name in ('survey','targeted','extension'):assert t.get(name)==before.get(name)
            scan=t['scan']
            if buttons.count():
                assert buttons.first.inner_text().startswith('Face '+str(t['local']['crop']['contact']['face'])+' ')
            assert scan['edgeIndex']==row['edgeIndex'] and scan['faces']==row['total']
            for k,c in scan['cases'].items():
                assert sum(c['counts'])==scan['faces']
                if case=='CS23-9226':
                    ref=prior['reports'][j]['cases'][k]
                    assert c['counts']==ref['counts']
                    for group in ('outside','ambiguous'):
                        for a,b in zip(c[group],ref[group],strict=True):
                            assert a['face']==b['face']
                            assert max(abs(a[f]-b[f]) for f in ('low','high'))<=1e-14
            with (folder/f'{case}_{j}.json').open('x') as f:json.dump(scan,f)
            if 'extension' in t:
                with (folder/('browser_'+str(row['edgeIndex'])+'.json')).open('x') as f:json.dump(t['extension'],f)
            print('PASS',case,row['pair'],[(len(c['outside']),len(c['ambiguous'])) for c in scan['cases'].values()],flush=True)
    p.locator('#middleSeconds').fill('0')
    assert p.is_disabled('#middleScan') and not p.inner_text('#middleScanResult') and 'scan' not in save()
    assert not errors,errors
    browser.close()
