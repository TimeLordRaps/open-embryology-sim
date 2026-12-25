import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_identity import *
from scipy.optimize import linear_sum_assignment
from itertools import permutations
from playwright.sync_api import sync_playwright
import sys,math

rng=np.random.default_rng(418)
for size in range(2,7):
    for trial in range(12):
        cost=rng.integers(0,14,(size,size)).astype(float)
        np.fill_diagonal(cost,1)
        got=thresholds(cost)
        for i in range(size):
            expected=min(max(1,max(cost[j,p[j]] for j in range(size))) for p in permutations(range(size)) if p[i]!=i)
            assert got[i]==expected
data=load('atlas_identity.js')
crops=load('atlas_crop_hashes.js')
assert data.keys()==crops.keys()
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=375,height=800))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri())
    for case,d in data.items():
        p.select_option('#pathCase',case)
        assert (d['am'],d['tif'])==((PINS['am'],PINS['tif']) if case.endswith('6524') else PAIRS[case])
        assert len(d['rows'])==10
        for name,r in d['rows'].items():
            p.select_option('#pathLabel',name)
            assert r['code']!=r['declared']
            assert f"Grid value {r['code']} · Material position {r['code']} · Declared identifier {r['declared']}"==p.inner_text('#pathIdentity')
            original=p.inner_text('#pathExample')
            boundary=math.ceil(r['alternative'])
            for k,expected in [(boundary-1,'Unique'),(boundary,'Ambiguous')]:
                p.locator('#pathTolerance').fill(str(k))
                assert p.inner_text('#pathAmbiguity').startswith(expected)
                assert original==p.inner_text('#pathExample')
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate("()=>{const id=document.getElementById('pathCase').value;atlasIdentity[id].am='wrong'}")
    p.locator('#pathTolerance').fill('1')
    assert 'UNKNOWN' in p.inner_text('#pathIdentity') and not p.inner_text('#pathAmbiguity')
    assert not errors,errors
    browser.close()
print('PASS independent permutations and viewer',flush=True)

if '--atlas' in sys.argv:
    for case,d in data.items():
        get=read if case.endswith('6524') else lambda ext:fetch(case,ext)
        head=get('am')[:262144].decode('latin1').split('    Materials {\n')[1].split('\n    }')[0]
        entries=re.findall(r'^        ([^{}\n]+) \{\n([^{}]*)\}',head,re.M)
        with Image.open(io.BytesIO(get('tif'))) as im:
            palette=np.array(im.getpalette()).reshape(-1,3)[1:len(entries)]
        colors=np.array([[float(c)*255 for c in re.search(r'Color ([0-9.eE+ -]+)',b)[1].split()] for _,b in entries[1:]])
        dist=np.abs(colors[:,None,:]-palette).max(axis=2)
        for name,row in d['rows'].items():
            i=row['code']-1
            assert entries[i+1][0]==name
            for limit,possible in [(np.nextafter(row['alternative'],-np.inf),False),(row['alternative'],True)]:
                forbidden=dist>limit
                forbidden[i,i]=True
                a,b=linear_sum_assignment(forbidden.astype(float))
                assert bool(not forbidden[a,b].any())==possible
        print('PASS',case,'assignment thresholds',flush=True)
