import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from atlas_transport import ROOT,load,read,fetch
from playwright.sync_api import sync_playwright
import sys

data=load('atlas_crop_hashes.js')
# The number of path states per specimen follows from the separately built atlas_crop_hashes.js and
# atlas_joint.js (data/derived/, licence not cleared), so it is counted from them, not written here.
joint=load('atlas_joint.js')
states={case:sum(len(joint['cases'][case][g][name][kind]['steps']) for g,labels in meta['crops'].items()
                 for name,kinds in labels.items() for kind in kinds) for case,meta in data.items()}
with sync_playwright() as driver:
    b=driver.chromium.launch(headless=True)
    p=b.new_page(viewport=dict(width=390,height=840))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#atlasLocal')
    def upload(raw):
        p.set_input_files('#atlasLocal',dict(name='labels.am',mimeType='application/octet-stream',buffer=raw))
        p.locator("#atlasMessage").filter(has_text="Checking").wait_for(state="hidden",timeout=90000)
    upload(b'bad')
    assert p.is_hidden('#pathScene') and 'UNKNOWN' in p.inner_text('#atlasMessage')
    if '--atlas' in sys.argv:
        for case,meta in data.items():
            p.select_option('#pathCase',case)
            p.select_option('#pathGap','2')
            p.select_option('#pathLabel',next(iter(meta['crops']['2'])))
            raw=read('am') if case.endswith('6524') else fetch(case,'am')
            upload(raw)
            if case=="CS13-836":
                p.evaluate("""()=>{const entry=Object.values(Object.values(atlasCropHashes['CS13-836'].crops['2'])[0])[0];window.firstEntry=entry;window.goodHash=entry.hash;entry.hash='0'.repeat(64)}""")
                upload(raw)
                assert p.is_hidden('#pathScene') and 'crop mismatch' in p.inner_text('#atlasMessage')
                p.evaluate("()=>{window.firstEntry.hash=window.goodHash}")
                upload(raw)
            del raw
            print(case,p.inner_text('#atlasMessage'),flush=True)
            assert p.is_visible('#pathScene'),p.inner_text('#atlasMessage')
            n=p.evaluate("""id=>{
              const el=k=>document.getElementById(k);
              const pick=(k,v)=>{el(k).value=v;el(k).onchange()};
              let count=0;
              for(const [g,labels] of Object.entries(atlasCropHashes[id].crops)){
                pick('pathGap',g);
                for(const [name,kinds] of Object.entries(labels)){
                  pick('pathLabel',name);
                  for(const [kind,crop] of Object.entries(kinds)){
                    pick('pathKind',kind);
                    const steps=atlasJoint.cases[id][g][name][kind].steps;
                    steps.forEach((s,i)=>{
                      pick('pathReveal',i);
                      if(el('pathScene').hidden||!el('pathSceneStatus').textContent.startsWith((i+2)+' of '))throw Error('step');
                      if(!el('pathPlanes').textContent.includes(String(crop.origin[2])))throw Error('origin');
                      count++;
                    });
                  }
                }
              }
              return count;
            }""",case)
            print('states',n,flush=True)
            assert n==states[case],(n,states[case])
            p.select_option('#atlasPitch','table')
            p.check('#pathUnits')
            p.select_option('#pathSeconds','60')
            assert '60 seconds' in p.inner_text('#atlasMessage')
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.select_option('#pathCase',next(k for k in data if k!=case))
            assert p.is_hidden('#pathScene')
            p.click('#atlasClear')
            assert not p.inner_text('#pathSceneStatus')
    assert not errors,errors
    b.close()
print('PASS local atlas scene')
