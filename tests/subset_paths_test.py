import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from subset_paths import score,verify,load,ROOT,np
from scipy.ndimage import binary_propagation
from playwright.sync_api import sync_playwright
from itertools import combinations

rng=np.random.default_rng(607)
for gap in (2,4,8):
    items=[]
    for j in range(35):
        m=rng.random((gap+1,3,3))<rng.uniform(.05,.95)
        m[0,1,1]=m[-1,1,1]=True
        items.append(('synthetic',m))
    result=score(items,gap)
    first=[gap]*len(items)
    for mask,hits in enumerate(result['hits']):
        known=[0,gap]+[i for i in range(1,gap) if mask&(1<<(i-1))]
        n=0
        for j,(_,m) in enumerate(items):
            answers=[]
            for value in (False,True):
                filled=np.full_like(m,value)
                filled[known]=m[known]
                seed=np.zeros_like(m)
                seed[0]=m[0]
                answers.append(binary_propagation(seed,mask=filled)[-1].any())
            if answers[0]==answers[1]:
                n+=1
                first[j]=min(first[j],len(known)-2)
        assert n==hits
    assert [first.count(i) for i in range(gap)]==result['private']
data=load('subset_paths.js')
verify(data,load('shared_paths.js'))
labels=load('atlas_paths.js')
with sync_playwright() as driver:
    b=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=b.new_page(viewport=dict(width=375,height=900))
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.goto((ROOT/'pages/section_view.html').as_uri())
    count=0
    for case,groups in data.items():
        p.select_option('#pathCase',case)
        for g,rows in groups.items():
            p.select_option('#pathGap',g)
            total=sum(r['hits'][-1] for r in rows)
            connected=sum(r['kept']+r['lost'] for r in labels[case][g].values())
            for budget in range(1,int(g)):
                p.select_option('#pathBudget',str(budget))
                masks=sorted(sum(2**i for i in x) for x in combinations(range(int(g)-1),budget))
                def training(i):
                    return sum(sum(r['hits'][i] for r in d[g])/sum(r['hits'][-1] for r in d[g]) for other,d in data.items() if case!=other)
                assert int(p.input_value('#subsetChoice'))==max(masks,key=training)
                shared=sum(max(r['hits'][i] for i in masks) for r in rows)
                separate=sum(sum(r['private'][:budget+1]) for r in rows)
                fixed=max(sum(r['hits'][i] for r in rows) for i in masks)
                assert fixed<=shared<=separate<=total
                assert p.inner_text('#subsetLimits')==f'Best fixed set {fixed} · Best per group {shared} · Best per window {separate}'
                if budget<int(g)-1:
                    assert total-separate>=connected
                    assert f'{total-separate-connected} disconnected windows' in p.inner_text('#subsetReasons')
                else:
                    assert fixed==total
                for i in masks:
                    p.select_option('#subsetChoice',str(i))
                    hits=sum(r['hits'][i] for r in rows)
                    assert p.inner_text('#subsetResult').startswith(f'{hits} resolved · {total-hits} unknown')
                    count+=1
                assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    b.close()
print('PASS subset controls',count)
