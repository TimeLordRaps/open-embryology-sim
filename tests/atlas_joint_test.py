import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_joint import *
from atlas_spacing import solve
from itertools import product
from playwright.sync_api import sync_playwright
import local_data, atlas_joint, atlas_spacing, atlas_transport
local_data.use_derived_root(atlas_joint, atlas_spacing, atlas_transport)  # their input digests read data/derived/ (files not redistributed)

# Enumerate completions of a narrow turning passage with unequal pitches.
for pitch in ([4,6,10],[7,3,12]):
    state=np.zeros((4,11,11),np.uint8)
    state[0,0,0]=state[-1,0,1]=1
    state[1:-1,0,:2]=2
    u=upper(state,pitch)
    for bits in product((0,1),repeat=4):
        m=state.copy()
        m[m==2]=bits
        exact=np.array(solve(m.astype(bool),pitch))
        assert np.all(exact<=u+1e-12)
        assert np.max(abs(upper(m,pitch)-exact))<2e-11

data=load('atlas_joint.js')
assert data['source']==pins()
scale=load('atlas_spacing.js')
trace=load('atlas_transport.js')
assert scale['source']==fingerprints() and trace['source']==hashes()
checked=0
for case,groups in data['cases'].items():
    for gap,labels in groups.items():
        for name,examples in labels.items():
            for kind,row in examples.items():
                a=scale['cases'][case]['values'][gap][name][kind]
                r=trace['cases'][case][gap][name][kind]
                assert row['origin']==a['origin']==r['origin']
                for key,ref in a['results'].items():
                    prev=np.ones(2)
                    for s,q in zip(row['steps'],r['trace'],strict=True):
                        vals=np.array(s['bounds'][key])
                        assert s['offset']==q['plane']
                        assert np.all(vals<=prev+1e-12) and np.all(vals>=0)
                        assert np.all(vals+1e-12>=ref)
                        prev=vals
                        checked+=2
                    assert np.max(abs(prev-ref))<2e-11
assert checked==5478
print('PASS',checked,'scenario-time checks',flush=True)

with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport=dict(width=375,height=800))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri())
    count=p.evaluate("""()=>{
      const el=k=>document.getElementById('path'+k);
      function pick(k,v){el(k).value=v;el(k).onchange()}
      let count=0;
      for(const [c,groups] of Object.entries(atlasJoint.cases)){
        pick('Case',c);
        for(const [g,labels] of Object.entries(groups)){
          pick('Gap',g);
          for(const [l,examples] of Object.entries(labels)){
            pick('Label',l);
            for(const [k,r] of Object.entries(examples)){
              pick('Kind',k);
              for(const [t,seconds] of [1,60].entries()){
                pick('Seconds',seconds);
                if(el('Reveal').options.length!==r.steps.length)throw Error('missing step');
                r.steps.forEach((s,i)=>{
                  pick('Reveal',i);
                  const full=i===Number(g)-1;
                  const ref=atlasSpacing.cases[c].values[g][l][k].results;
                  const lines=el('Scenario').querySelectorAll('p');
                  if(lines.length!==3)throw Error('render');
                  ['centres','edges','table'].forEach((name,j)=>{
                    const v=(full?ref:s.bounds)[name][t];
                    const shown=lines[j].textContent.split(' ').at(-1);
                    if(v>=1e-12&&!(Math.abs(parseFloat(shown)/100-v)<v*.00051))throw Error('value');
                  });
                  if(full!==el('Joint').textContent.startsWith('Spacing scenarios'))throw Error('state');
                  count++;
                });
              }
            }
          }
        }
      }
      return count;
    }""")
    assert count==1826 and not errors,errors
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert p.evaluate("""()=>{
      const el=k=>document.getElementById('path'+k);
      const r=atlasJoint.cases[el('Case').value][el('Gap').value][el('Label').value][el('Kind').value];
      r.origin[0]++;
      el('Seconds').onchange();
      return el('Reveal').disabled && !el('Scenario').textContent && el('Joint').textContent.startsWith('UNKNOWN');
    }""")
    b.close()
print('PASS',count,'interactive states')
