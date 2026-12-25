import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from atlas_extension import *
from itertools import combinations
from playwright.sync_api import sync_playwright
from statistics import median
assert normalize(' Heart__LUMEN ')==normalize('heart lumen')
assert normalize('heart incl lumen')!=normalize('heart')
assert column(26)=='Z' and column(27)=='AA' and column(75)=='BW'
entries=[('background',0,0),('a',1,3),('b',2,3),('c',3,1),('c',4,2),('d',5,6)]
trial=list(match(dict(A='a',B='c',C='e',D='d',E='f',F='f',G='b'),entries,{'G'}))
assert [s for _,s,_ in trial]==['ambiguous identifier','ambiguous name','no exact name','matched','ambiguous name','ambiguous name','original']
d=load('atlas_extension.js')
prior=load('atlas_convention.js')['cases']
assert d['prior']==sha256(derived_bytes('atlas_convention.js')).hexdigest()
assert d['archive']==ARCHIVE and d['workbook']==BOOK and d['cases'].keys()==prior.keys()
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport=dict(width=375,height=800))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#paths')
    for case,rows in d['cases'].items():
        p.select_option('#pathCase',case)
        assert len(rows)==57
        assert set(k for k,v in rows.items() if v['status']=='original')==set(r['cell'] for r in prior[case].values())
        eligible=[k for k,v in rows.items() if v['status']=='eligible']
        assert all(rows[k]['name'] not in map(normalize,prior[case]) for k in eligible)
        assert p.inner_text('#extraCoverage').startswith(str(len(eligible))+' eligible of 47')
        for cell,v in rows.items():
            assert cell in p.inner_text('#extraCoverage' if v['status']=='eligible' else '#extraExcluded')
        results=[]
        for a,other in combinations(eligible,2):
            x,y=rows[a],rows[other]
            p.select_option('#extraPair',a+'-'+other)
            shown=p.inner_text('#extraResult').split(' · ')
            values=[]
            for method,text in zip(['code','declared'],shown,strict=True):
                f=math.exp(abs(math.log(x[method]/x['volume'])-math.log(y[method]/y['volume'])))
                assert math.isclose(float(text.split()[-1][:-1]),f,rel_tol=5.1e-6)
                values.append(f)
            results.append(values)
        buttons=p.locator('#extraExceptions button')
        assert buttons.count()==sum(x>y for x,y in results)
        for button in buttons.all():
            button.click()
            u,v=p.input_value('#extraPair').split('-')
            assert button.inner_text()==rows[u]['name']+' / '+rows[v]['name']
            assert any(rows[k]['name'] in ('lung mesenchyme','cushion tissue') for k in (u,v))
        score=p.inner_text('#extraScore')
        if results:
            wins=sum(a<b for a,b in results)
            assert score.startswith(f'Position closer in {wins} of {len(results)} pairs')
            print(case,score)
        else:
            assert 'UNKNOWN' in score and p.is_disabled('#extraPair')
        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate("()=>{atlasExtension.workbook='wrong';document.getElementById('pathTolerance').oninput()}")
    assert 'UNKNOWN' in p.inner_text('#extraScore') and not p.inner_text('#extraCoverage')
    assert not errors,errors
    b.close()
print('PASS new panel, exclusions and metadata mismatch')
