import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from source_digest import same_source  # line-ending-neutral source check
import os
from section_target import *
from playwright.sync_api import sync_playwright
import math,sys

# Independent exhaustive enumeration on a common denominator.
rng=np.random.default_rng(81)
for n in range(4,25):
    train=[rng.integers(0,10,m) for m in [8,15]]
    cuts=boundaries(train,n)
    assert cuts[0]==0 and cuts[-1]==n and np.all(np.diff(cuts)>0)
    widths=list(map(int,np.diff(cuts)))
    size=math.lcm(*widths)
    for p in [np.ones(n,int),np.eye(1,n,n//2,dtype=int)[0],rng.integers(0,4,n)+1]:
        estimates=[sum(w*p[a+t*w//size] for a,w in zip(cuts,widths)) for t in range(size)]
        assert sum(estimates)==size*p.sum()
        expected=[100*np.mean(abs(np.array(estimates)/p.sum()-1)),100*estimates.count(0)/size]
        np.testing.assert_allclose(evaluate(p,cuts),expected,atol=0.00000051,rtol=0)
for train in [[np.zeros(8)]*2,[np.array([1,np.nan])]*2,[np.ones(6)]]:
    try:boundaries(train,12)
    except ValueError:continue
    raise AssertionError('invalid input')
d=load('src/section_target.js')
for f,h in d['inputs'].items():
    assert same_source(f,h)
grids={**load('src/section_errors.js'),'CS18-6524':load('src/section_middle.js')}
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport=dict(width=375,height=850))
    page.goto((ROOT/'pages/section_view.html').as_uri()+'#target')
    if len(sys.argv)>1:page.locator('#target').screenshot(path=sys.argv[1])
    print(page.inner_text('#targetNote'))
    for name in ['',*grids['CS18-6524']['labels']]:
        page.select_option('#targetLabel',name)
        for i,(key,g) in enumerate(grids.items()):
            pairs=[]
            for label in ([name] if name else g['labels']):
                axes=[v['labels'][label]['budget'] for other,v in grids.items() if other!=key]
                k=min(range(3),key=lambda a:max(v[a][0][0] for v in axes))
                err,_,miss=g['labels'][label]['budget'][k][0]
                pairs.append([err,100*miss/g['dims'][k],*d['scores'][key][label][k]])
            row=page.locator('#targetRows tbody tr').nth(i).inner_text()
            for v in np.mean(pairs,axis=0):
                assert f'{v:.2f}%' in row,(v,row)
    for width in [320,375,1100]:
        page.set_viewport_size(dict(width=width,height=850))
        assert page.locator('#targetRows').evaluate('t=>t.getBoundingClientRect().right<=innerWidth')
    page.evaluate("sectionTarget.sources['CS18-6524']='stale';showTarget()")
    assert page.locator('#targetRows tbody tr').count()==0
    assert 'unavailable' in page.inner_text('#targetNote')
    browser.close()
print('PASS exhaustive offsets, aggregate bindings, browser and stale source')
