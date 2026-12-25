import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from section_registration import *
from playwright.sync_api import sync_playwright
import sys

rng=np.random.default_rng(974)
a=rng.uniform(.2,.8,(9,3))
for order in permutations(range(3)):
    for sign in product([-1,1],repeat=3):
        delta=np.array(sign)*-.5+.5+[.05,-.03,.11]
        b=a[:,order]*sign+delta
        o,s,d=fit(a,b)
        assert o==order and s==sign
        np.testing.assert_allclose(d,delta,atol=1e-14)
try:fit(a,a*0)
except ValueError:pass
else:raise AssertionError('rank')
p=np.array([2.,3.,1.,6.])
np.testing.assert_allclose(project(p,-1,1,4)[0],p[::-1])
assert project(p,1,.5,4)[1]==7/12
assert project(p,1,2,4)[0][-1]==12
d=load('section_registration.js')
assert sha256(derived_bytes('section_target.js')).hexdigest()==d['input']
base=load('section_target.js')
grids={**load('section_errors.js'),'CS18-6524':load('section_middle.js')}
names=sorted(grids['CS18-6524']['labels'])
train=[{k:[rng.integers(0,20,25) for _ in range(3)] for k in names} for _ in range(2)]
for name in ['Heart_lumen','Neural_tube','Stomach']:
    b={k:rng.random(3) for k in names}
    keep=anchors(names,name)
    out=plan(train,b,name,[20]*3)
    for k in set(names)-set(keep):b[k][:]=np.nan
    for x,y in zip(out,plan(train,b,name,[20]*3)):np.testing.assert_array_equal(x,y)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page(viewport=dict(width=375,height=850))
    page.goto((ROOT/'pages/section_view.html').as_uri()+'#target')
    page.select_option('#alignment','aligned')
    print(page.inner_text('#targetRows'),page.inner_text('#targetNote'))
    if len(sys.argv)>1:page.locator('#target').screenshot(path=sys.argv[1])
    for label in ['',*names]:
        page.select_option('#targetLabel',label)
        for i,(key,g) in enumerate(grids.items()):
            rows=[]
            for name in ([label] if label else names):
                inputs=[v['labels'][name]['budget'] for k,v in grids.items() if k!=key]
                axis=min(range(3),key=lambda j:max(v[j][0][0] for v in inputs))
                rec=d['scores'][key][name]
                assert rec['landmarks']==len(anchors(names,name))
                rows.append([*base['scores'][key][name][axis],*rec['axes'][axis],*rec['distance']])
            values=np.mean(rows,0)
            line=page.locator('#targetRows tbody tr').nth(i).inner_text()
            loc=page.locator('#locationRows tr').nth(i).inner_text()
            for x in values[:4]:assert f'{x:.2f}%' in line
            for x in values[4:]:assert f'{x:.3f}' in loc
    for width in [320,375,1100]:
        page.set_viewport_size(dict(width=width,height=850))
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.evaluate("sectionRegistration.sources['CS18-6524']='stale';showTarget()")
    assert page.is_hidden('#locations') and 'unavailable' in page.inner_text('#targetNote')
    page.select_option('#alignment','plain')
    assert page.locator('#targetRows tbody tr').count()==3
    browser.close()
print('PASS orientations, exclusions, edge transport, browser')
