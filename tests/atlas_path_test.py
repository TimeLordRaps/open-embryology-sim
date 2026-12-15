import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_path import *
from playwright.sync_api import sync_playwright

shared=load("shared_paths.js")
cases=[]
for key in ['bridge','lost','kept','absent']:
    m=np.zeros((3,11,11),bool)
    m[0,0,0]=m[2,0,int(key in ('lost','absent'))]=True
    if key in ('lost','kept'):
        m[1,0,:2]=True
    assert classify(m)==key
    cases.append((dict(examples={key:{}}),key,m))
check(cases)
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page()
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#paths')
    for width in [375,1200]:
        p.set_viewport_size(dict(width=width,height=900))
        for name,groups in load('atlas_paths.js').items():
            p.select_option('#pathCase',name)
            for g,group in groups.items():
                p.select_option('#pathGap',g)
                for k,r in group.items():
                    p.select_option('#pathLabel',k)
                    n=sum(r[a] for a in ('bridge','lost','kept','absent'))
                    assert 0<=n<=r['total']
                    for budget in range(1,int(g)):
                        p.select_option('#pathBudget',str(budget))
                        result=p.inner_text('#pathReplay')
                        slabs=shared[name][g]
                        cards=p.locator('#pathShared article').all_text_contents()
                        assert len(cards)==5
                        cards=cards[2:]
                        total=sum(sum(s['labels'].values()) for s in slabs)
                        for card,policy in zip(cards,['vote','alternate','middle']):
                            done=selected=used=0
                            for slab in slabs:
                                bins=slab['plans'][policy]['bins']
                                used+=min(budget,max(i+1 for row in bins.values() for i,x in enumerate(row) if x))
                                done+=sum(sum(row[:budget]) for row in bins.values())
                                selected+=sum(bins.get(k,[])[:budget])
                            assert f"{used} sections · {done} resolved · {total-done} unknown · {k} {selected} of {n}" in card
                        if not n:
                            assert result=='No eligible windows.'
                            continue
                        assert set(r['replay'])=={'adaptive','alternate','middle'}
                        for policy,title in [('adaptive','Smaller face first'),('alternate','Alternating ends'),('middle','Midpoints')]:
                            bins=r['replay'][policy]
                            assert len(bins)==int(g)-1 and sum(bins)==n and min(bins)>=0
                            assert bins[-1]>=r['kept']+r['lost']
                            unknown=sum(bins[budget:])
                            used=sum(sum(bins[j:]) for j in range(budget))
                            assert f"{title} · Resolved {n-unknown} · Unknown {unknown} · Planes used {used}" in result
                    for offset,q in r.get("observations",{}).items():
                        assert q["connected"]+q["disconnected"]+q["unknown"]==n
                        assert q["bridgesExcluded"]<=min(q["disconnected"],r["bridge"])
                        assert f"Offset +{offset} · Connected {q['connected']} · Disconnected {q['disconnected']} · Unknown {q['unknown']} · Bridges ruled out {q['bridgesExcluded']} of {r['bridge']}" in p.inner_text("#pathEvidence")
                    assert len(r.get("observations",{}))==(0 if not n else 1 if g=="2" else 3)
                    c=r['comparison']
                    assert c['cells']==121*(int(g)-1)*n
                    assert c['bridge']==r['bridge']+c['introduced']
                    assert c['lost']==r['lost']-c['fixed']
                    if n:
                        assert f"Corrected {c['fixed']} · New errors {c['introduced']}" in p.inner_text('#pathComparison')
                        assert f"{c['shape']:,}" in p.inner_text('#pathCells')
                    else:
                        assert 'UNKNOWN' in p.inner_text('#pathComparison')
                    assert p.inner_text('#pathCounts').startswith(str(n)+' ')
                    assert p.locator('#pathKind option').count()==len(r['examples'])
                    for key,ex in r['examples'].items():
                        p.select_option('#pathKind',key)
                        assert ', '.join(map(str,ex['origin'])) in p.inner_text('#pathExample')
                        assert p.inner_text('#pathExample').count('%')==3
                        assert all(0<=f<=1 and 0<=e<=1e-5 for f,e in ex['results'])
                    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    b.close()
print('PASS path controls')
