import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_spacing import *
from playwright.sync_api import sync_playwright

# Dense independent operator on a winding mask with nonuniform steps.
m=np.ones((4,11,11),bool)
m[:,2:]=False
m[:,:,3:]=False
m[1,0,1]=m[2,1,0]=False
coords=np.argwhere(m)
for pitch in ([3,7,12],[5,4,1]):
    q=np.zeros((len(coords),len(coords)))
    for i,a in enumerate(coords):
        for j,b in enumerate(coords):
            diff=np.abs(a-b)
            if sum(diff)==1:
                q[i,j]=10/pitch[2-diff.argmax()]**2
                q[i,i]-=q[i,j]
    w,v=np.linalg.eigh(q)
    x=(coords[:,0]==0).astype(float)
    for seconds,f in zip([1,60],solve(m,pitch),strict=True):
        y=v@(np.exp(w*seconds)*(v.T@x))
        assert abs(f-y[coords[:,0]==3].sum()/x.sum())<1e-11

d=load('atlas_spacing.js')
assert fingerprints()==d['source'] and d['tableHash']==TABLE_HASH
base=load('atlas_paths.js')
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=375,height=800))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri())
    for case,groups in base.items():
        c=d['cases'][case]
        p.select_option('#pathCase',case)
        assert c['planes']=={'CS13-836':247,'CS18-6524':956,'CS23-9226':208}[case]
        assert ('mismatch' in p.inner_text('#pathAlignment'))==(c['planes']!=c['sections'])
        assert (c['sections'],c['pitches']['table'][2])==TABLE[case]
        deltas=[]
        for g,group in groups.items():
            p.select_option('#pathGap',g)
            for name,meta in group.items():
                p.select_option('#pathLabel',name)
                if not meta['examples']:assert 'UNKNOWN' in p.inner_text('#pathScale')
                for kind,example in meta['examples'].items():
                    p.select_option('#pathKind',kind)
                    a=c['values'][g][name][kind]
                    assert a['origin']==example['origin']
                    r=a['results']
                    deltas.append(abs(r['centres'][1]-r['table'][1]))
                    for i,time in enumerate(['1','60']):
                        p.select_option('#pathSeconds',time)
                        texts=p.locator('#pathScale strong').all_text_contents()
                        for k,text in zip(['centres','edges','table'],texts,strict=True):
                            f=r[k][i]
                            assert 0<=f<=1
                            if kind in ('bridge','absent'):assert f<1e-12
                            if f>=1e-12:assert abs(float(text.split(' · ')[1][:-1])/100-f)<f*.00051
                        assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
        print(case,c['pitches']['centres'],len(deltas),max(deltas))
    assert not errors,errors
    browser.close()
