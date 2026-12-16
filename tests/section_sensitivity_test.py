import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from source_digest import same_source  # line-ending-neutral source check
import os
from section_sensitivity import *
from playwright.sync_api import sync_playwright
import sys
d=load('src/section_sensitivity.js')
base=load('src/section_target.js')
grids={**load('src/section_errors.js'),'CS18-6524':load('src/section_middle.js')}
for f,h in d['inputs'].items():assert same_source(f,h)
assert d['runs']==32 and d['seed']==SEED
a={'A':np.array([.01,.6,.99])}
noise={'A':np.array([-1,.5,1])}
np.testing.assert_allclose(jitter(a,noise,5)['A'],[0,.625,1])
np.testing.assert_array_equal(jitter(a,noise,0)['A'],a['A'])
# Identity resampling on a matching grid must give the original boundaries.
rng=np.random.default_rng(22)
for n in (8,16,64):
    x=[rng.integers(1,40,n) for _ in range(2)]
    np.testing.assert_array_equal(control([{'a':[p]} for p in x],'a',0,n),boundaries(x,n))
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=375,height=850))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#target')
    for mode,left,right in [('resample','base','matched'),('matched','matched','aligned'),('1','aligned','1'),('5','aligned','5')]:
        p.select_option('#alignment',mode)
        p.select_option('#targetLabel','')
        print(mode,p.inner_text('#targetNote'))
        if mode=='5' and len(sys.argv)>1:p.locator('#target').screenshot(path=sys.argv[1])
        for name in ['',*sorted(grids['CS18-6524']['labels'])]:
            p.select_option('#targetLabel',name)
            for i,(key,g) in enumerate(grids.items()):
                scores=[]
                for label in ([name] if name else g['labels']):
                    inputs=[v['labels'][label]['budget'] for k,v in grids.items() if k!=key]
                    axis=min(range(3),key=lambda j:max(v[j][0][0] for v in inputs))
                    r=d['scores'][key][label]
                    assert r['axis']==axis
                    before=base['scores'][key][label][axis] if left=='base' else r[left]
                    scores.append([*before,*r[right]])
                cells=p.locator('#targetRows tbody tr').nth(i).locator('td').all_text_contents()
                for j,s in enumerate(np.mean(scores,0)):
                    assert abs(float(cells[1+j%2].split(' → ')[j//2][:-1])-s)<.005001
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate("sectionSensitivity.runs=0;showTarget()")
    assert 'unavailable' in p.inner_text('#targetNote') and not p.locator('#targetRows tbody tr').count()
    browser.close()
print('PASS matched controls, jitter boundaries, score bindings and browser')
