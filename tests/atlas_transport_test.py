import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_transport import hashes,load,ROOT
from playwright.sync_api import sync_playwright
from statistics import mean
from math import isfinite

data=load('atlas_transport.js')
assert data['source']==hashes()
baseline=load('atlas_paths.js')
rows=[]
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=375,height=810))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#paths')
    for case,groups in baseline.items():
        p.select_option('#pathCase',case)
        for gap,group in groups.items():
            p.select_option('#pathGap',gap)
            for name,meta in group.items():
                p.select_option('#pathLabel',name)
                if not meta['examples']:
                    assert 'UNKNOWN' in p.inner_text('#pathTransfer')
                    assert not p.inner_text('#pathTrace')
                for kind,example in meta['examples'].items():
                    p.select_option('#pathKind',kind)
                    r=data['cases'][case][gap][name][kind]
                    assert r['origin']==example['origin']
                    assert abs(r['reference']-example['results'][0][0])<=1e-5
                    rows.append(r)
                    trace=r['trace']
                    assert trace[0]['plane'] is None
                    assert len(trace)<=int(gap)
                    assert trace[0]['upper']<=r['previous']<=1
                    assert trace[-1]['upper']-trace[-1]['lower']<3e-11
                    lines=p.locator('#pathTrace article p').all_text_contents()
                    remaining=set(range(1,int(gap)))
                    previous=1
                    for i,(step,line) in enumerate(zip(trace,lines,strict=True)):
                        if i:
                            assert step['plane'] in (min(remaining),max(remaining))
                            remaining.remove(step['plane'])
                            assert line.startswith('Added depth '+str(step['plane']+r['origin'][2]))
                        assert 0<=step['lower']<=step['upper']<=previous+1e-12
                        for value in (step['full'],r['reference']):
                            assert step['lower']-1e-12<=value<=step['upper']+1e-12
                        previous=step['upper']
                        fields=line.split(' · Range ')[1].replace(' · Filled ',' to ').split(' to ')
                        for field,key in zip(fields,['lower','upper','full'],strict=True):
                            actual=step[key]
                            assert abs(float(field[:-1])/100-actual)<=max(1e-15,actual*.000501)
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate("()=>{for(const a of Object.values(atlasTransport.cases))for(const b of Object.values(a))for(const c of Object.values(b))for(const r of Object.values(c))r.origin[0]++}")
    p.select_option('#pathCase','CS13-836')
    p.select_option('#pathGap','2')
    p.select_option('#pathLabel','Mesonephros')
    assert p.locator('#pathKind option').count()>0
    assert 'UNKNOWN' in p.inner_text('#pathTransfer') and not p.inner_text('#pathTrace')
    assert not errors,errors
    browser.close()
print(len(rows),sum(len(r['trace']) for r in rows))
print('mean previous, upper, full grid',*[mean(f(r) for r in rows) for f in (lambda r:r['previous'],lambda r:r['trace'][0]['upper'],lambda r:r['reference'])])
print('improved',sum(r['previous']-r['trace'][0]['upper']>1e-6 for r in rows))
