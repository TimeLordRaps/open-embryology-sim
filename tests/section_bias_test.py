import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from section_bias import *
from playwright.sync_api import sync_playwright
d=load('section_bias.js')
assert d['input']==sha256(derived_bytes('section_sensitivity.js')).hexdigest()
prior=load('section_sensitivity.js')
for key,group in d['scores'].items():
    for name,r in group.items():
        assert r['runs']['0'][0]==prior['scores'][key][name]['aligned']
        assert set(map(int,r['runs']))==set(OFFSETS)
# Independent scalar redistribution of profile weights.
rng=np.random.default_rng(9)
for n in (12,35,71):
    t=[(rng.integers(0,30,23),s,x) for s,x in [(1,.13),(-1,.95)]]
    for v in OFFSETS:
        for cuts,adjust in zip(partitions(t,n,v),[[0],range(-5,6)]):
            mass=np.full(n,.5/n)
            for p,s,x in t:
                for a in adjust:
                    for j,w in enumerate(p):
                        pos=np.clip((s*(j+.5)/len(p)+x+(v+a)/100)*n-.5,0,n-1)
                        for k in {int(pos),min(n-1,int(pos)+1)}:
                            mass[k]+=.25*w*(1-abs(k-pos))/sum(p)/len(adjust)
            cdf=np.r_[0,mass.cumsum()]
            for j,c in enumerate(cuts[1:-1],1):
                assert abs(cdf[c]-j/4)<=min(abs(cdf-j/4))+1e-12
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport=dict(width=375,height=850))
    page.goto((ROOT/'pages/section_view.html').as_uri()+'#target')
    for mode in ['bias','spread']:
        page.select_option('#alignment',mode)
        for v in OFFSETS:
            page.select_option('#biasOffset',str(v))
            for i,g in enumerate(d['scores'].values()):
                cells=page.locator('#targetRows tbody tr').nth(i).locator('td').all_text_contents()
                expected=np.mean([r['runs'][str(v)] if mode=='spread' else [r['runs']['0'][0],r['runs'][str(v)][0]] for r in g.values()],0)
                for j in range(2):
                    got=[float(x[:-1]) for x in cells[j+1].split(' → ')]
                    np.testing.assert_allclose(got,expected[:,j],atol=.005001)
            assert ('Rounding sensitivity' in page.inner_text('#sensitivityInfo'))==(v==-1)
    page.locator('#target').screenshot()
    page.select_option('#targetLabel','Stomach')
    page.select_option('#biasOffset','-1')
    assert '137.47%' in page.inner_text('#sensitivityInfo')
    page.evaluate("sectionBias.sources['CS13-836']='stale';showTarget()")
    assert not page.locator('#targetRows tbody tr').count()
    browser.close()
print('PASS scalar projection, baseline, browser, mismatch')
