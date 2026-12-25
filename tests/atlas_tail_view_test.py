"""Exercise the two additional pinned specimens in one browser session."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_tail import ROOT,load,fetch,json,PAIRS,hashes
from atlas_spacing import table  # Table S1 rows, read from data/derived/table_s1.js
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
import os

report=json.loads((ROOT/'atlas_tail.json').read_text())
assert report['source']==hashes()
catalog=load('guided_catalog.js')['catalog']
published=load('atlas_convention.js')['cases']
# Keep large browser artifacts on the project drive for this child process.
with TemporaryDirectory(dir=ROOT) as scratch, sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True,downloads_path=scratch,env={**os.environ,'TEMP':scratch,'TMP':scratch})
    p=browser.new_page(viewport=dict(width=390,height=850))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/anatomy.html').as_uri())
    p.click('#reconstruct')
    p.click('#middleStudy summary')
    def send(data):
        p.set_input_files('#middleFile',dict(name='same.am',mimeType='application/octet-stream',buffer=data))
        p.wait_for_function("()=>/Matched|Unavailable/.test(document.getElementById('middleStatus').textContent)",timeout=90000)
        print(p.inner_text('#middleStatus'),errors,flush=True)
    def save():
        with p.expect_download() as ev:p.click('#middleSave')
        assert ev.value.suggested_filename=='specimen-'+number+'-sections.json'
        data=json.loads(ev.value.path().read_text())
        ev.value.delete()
        return data
    for case,(digest,_) in PAIRS.items():
        number=case.split('-')[1]
        g=catalog[digest]
        raw=fetch(case,'am')
        send(raw)
        assert 'Matched specimen '+number+'.' in p.inner_text('#middleStatus')
        assert p.locator('#middleLabel option').count()==10
        assert p.locator('#middleTailResult button').count()==0
        for code,item in g['entries'].items():
            p.select_option('#middleLabel',code)
            r=save()
            assert r['input']==digest and r['specimen']==case and r['dimensions']==g['dims']
            assert r['label']==int(code) and r['comparison']['candidate']==item['name']
            ref=published[case][item['name']]
            assert r['total']==ref['code'] and r['comparison']['cell']==ref['cell']
            assert r['scale']['publishedSections']==table(case)[0]
            assert r['scale']['cases']['table']['pitchMicrometres'][2]==table(case)[1]
            assert 'connectivity' not in r['comparison']
            assert 'targeted' not in r['tracer'] and 'survey' not in r['tracer']
        if not p.is_visible('#middleInterface'):
            p.click('#middleExchange summary')
        for row in report['cases'][case]['rows']:
            p.select_option('#middleLabel',str(row['selected']))
            p.select_option('#middleInterface',str(row['edgeIndex']))
            p.click('#middleSurvey')
            p.locator('#middleSurveyResult button').first.wait_for(timeout=90000)
            p.click('#middleTail')
            links=p.locator('#middleTailResult button')
            links.first.wait_for(timeout=90000)
            assert links.count()==24
            links.first.click()
            t=save()['tracer']
            assert t['survey']['stop']==row['stop']
            assert [s['face'] for s in t['survey']['sites']]==row['training']
            assert t['targeted']['screened']==row['screened']
            assert t['targeted']['pitches']==row['pitches']
            maximum=0
            for actual,expected in zip(t['targeted']['sites'],row['sites'],strict=True):
                outside=actual.pop('outside')
                # Edge and Node differ by one representable step in Math.exp
                # for specimen 9226. Bound only endpoint drift, well below
                # the solver's 1e-11 padding. Keep every discrete field exact.
                assert actual.keys()==expected.keys()
                assert actual['cases'].keys()==expected['cases'].keys()
                for k,v in expected['cases'].items():
                    observed=actual['cases'][k]
                    assert observed.keys()==v.keys() and observed['status']==v['status']
                    for field in ('low','high'):
                        delta=abs(observed[field]-v[field])
                        assert delta<=1e-14,(actual,expected)
                        maximum=max(maximum,delta)
                assert {k:v for k,v in actual.items() if k!='cases'}=={k:v for k,v in expected.items() if k!='cases'}
                assert set(outside)=={k for k,c in row['comparison'].items()
                    if actual['cases'][k]['low']>c['high'] or actual['cases'][k]['high']<c['low']}
            assert t['local']['crop']['centre']==row['sites'][0]['centre']
            print('PASS',case,row['pair'],row['stop'],'max endpoint drift',maximum,flush=True)
            assert not p.inner_text('#middleExtended')
            if row['stop']=='GEOMETRIC_TARGET_MET':
                assert p.is_disabled('#middleExtend')
                continue
            plans=json.loads((ROOT/'coverage_extension.json').read_text())['results']
            plan=next(r['extension'] for r in plans if r['edge']==row['edgeIndex'])
            p.click('#middleExtend')
            p.click('#middleExtend')
            assert not p.inner_text('#middleExtended')
            p.click('#middleExtend')
            link=p.locator('#middleExtended button').first
            link.wait_for(timeout=240000)
            face=int(link.get_attribute('data-face'))
            link.click()
            updated=save()['tracer']
            assert updated['survey']==t['survey']
            extra=updated['extension']
            assert extra['plan']==plan and plan['remaining']==0
            assert [s['face'] for s in extra['sites']]==plan['faces']
            assert updated['local']['crop']['contact']['face']==face
            for site in extra['sites']:
                assert set(site['cases'])==set(row['pitches'])
                for k,v in site['cases'].items():
                    assert 0<=v['low']<=v['high']<=1 and v['status']=='WITHIN_TARGET'
                    if site['face']==face:
                        pair=updated['local']['adaptive']['cases'][k]['history'][-1]['intervals']
                        r=next(x for x in pair if x['label']!=row['selected'])
                        assert (v['low'],v['high'])==(r['low'],r['high'])
            if os.environ.get('EMBRYO_GRID_CAPTURE'):
                target=ROOT/os.environ['EMBRYO_GRID_CAPTURE']
                with (target/('browser_'+str(row['edgeIndex'])+'.json')).open('x') as output:
                    json.dump(extra,output)
            print('Extended',len(extra['sites']),p.inner_text('#middleExtended'),flush=True)
    send(raw[:-1]+bytes([raw[-1]^1]))
    assert p.is_hidden('#middleReady') and p.locator('#middleLabel option').count()==0
    assert p.is_disabled('#middleTail') and not p.inner_text('#middleTailResult')
    assert not errors,errors
    browser.close()
print('PASS specimen switch, exports, targeting and changed fingerprint')
