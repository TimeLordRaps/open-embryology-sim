import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from atlas_convention import *
from itertools import combinations
from statistics import median
import sys
from playwright.sync_api import sync_playwright

data=load('atlas_convention.js')
identity=load('atlas_identity.js')
assert data['identity']==sha256(derived_bytes('atlas_identity.js')).hexdigest()
assert data['workbook']==BOOK and data['archive']==ARCHIVE
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport=dict(width=375,height=850))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#paths')
    for case,rows in data['cases'].items():
        p.select_option('#pathCase',case)
        eligible=[k for k,r in rows.items() if r['volume'] and r['code'] and r['declared']]
        distances=[]
        for a,bname in combinations(eligible,2):
            x,y=rows[a],rows[bname]
            errors2=[math.exp(abs(math.log(x[k]/x['volume'])-math.log(y[k]/y['volume']))) for k in ('code','declared')]
            if errors2[0]>errors2[1]:print('counterexample',case,a,bname,errors2,flush=True)
            distances.append(errors2)
        score=p.inner_text('#volumeScore')
        for i in range(2):
            assert math.isclose(float(score.split('×')[i].split()[-1]),median(v[i] for v in distances),rel_tol=5e-6)
        assert f"{sum(x<y for x,y in distances)} of {len(distances)}" in score
        for name,r in rows.items():
            p.select_option('#pathLabel',name)
            assert r['cell'] in p.inner_text('#volumeRow')
            if name not in eligible:
                assert p.is_disabled('#volumeOther') and 'Conflict' in p.inner_text('#volumeDetail')
                continue
            for other in eligible:
                if other==name:continue
                p.select_option('#volumeOther',other)
                fields=p.inner_text('#volumeDetail').rstrip('.').split(' · ')[1:]
                for k,text in zip(['volume','code','declared'],fields,strict=True):
                    assert math.isclose(float(text.split()[-1]),r[k]/rows[other][k],rel_tol=5e-6)
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.evaluate("()=>{atlasIdentity[document.getElementById('pathCase').value].am='changed';document.getElementById('pathTolerance').oninput()}")
    assert 'UNKNOWN' in p.inner_text('#volumeScore') and p.is_disabled('#volumeOther')
    assert not errors,errors
    b.close()
print('PASS browser ratios',flush=True)
if '--atlas' in sys.argv:
    refs=workbook()
    for case,rows in data['cases'].items():
        raw=read('am') if case.endswith('6524') else fetch(case,'am')
        assert sha256(raw).hexdigest()==identity[case]['am']
        js="""const a=require('fs').readFileSync(0),count=new Array(256).fill(0);
        if(process.argv[1]==='CS18-6524'){
          require('./src/slice_decode').stage18(a,plane=>{for(let i=0;i<plane.length;i++)count[plane[i]]++});
        }else{
          const v=require('./src/amira_volume').decodeAmira(a).values;
          for(let i=0;i<v.length;i++)count[v[i]]++;
        }
        console.log(JSON.stringify(count))"""
        counts=json.loads(subprocess.check_output(['node','-e',js,case],input=raw,cwd=ROOT))
        for name,r in rows.items():
            for k in ('cell','volume'):assert r[k]==refs[case][name][k]
            for k in ('code','declared'):assert r[k]==counts[identity[case]['rows'][name][k]]
        print('PASS independent Amira counts',case,flush=True)
