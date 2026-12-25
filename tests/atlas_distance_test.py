import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from atlas_distance import *
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from playwright.sync_api import sync_playwright
import subprocess,sys

data=load('src/atlas_distance.js')
for name,digest in data['source'].items():
    assert sha256((ROOT/name).read_bytes()).hexdigest()==digest

def oracle(grid,k,partners,grow,pitch,limit):
    inside=grid==k
    other=~inside if partners is None else np.isin(grid,partners)
    seeds,targets=(inside,other) if grow else (other,inside)
    seeds=seeds & ndi.binary_dilation(targets)
    ids=np.full(grid.shape,-1)
    keep=targets|seeds
    n=int(keep.sum())
    ids[keep]=np.arange(n)
    rows,cols,costs=[],[],[]
    for axis,w in enumerate(pitch[::-1]):
        a=np.moveaxis(ids,axis,0)
        x,y=a[1:],a[:-1]
        ok=(x>=0)&(y>=0)
        rows.append(x[ok])
        cols.append(y[ok])
        costs.append(np.full(int(ok.sum()),round(w*UNIT)))
    graph=coo_matrix((np.concatenate(costs),(np.concatenate(rows),np.concatenate(cols))),shape=(n,n)).tocsr()
    dist=dijkstra(graph,directed=False,indices=ids[seeds].astype('i'),min_only=True,limit=limit*UNIT)
    d,c=np.unique(dist[np.isfinite(dist)&(dist>0)],return_counts=True)
    return np.column_stack((d,c.cumsum())).astype(int).tolist()

rng=np.random.default_rng(71)
for _ in range(10):
    grid=rng.integers(0,4,(6,7,8))
    for grow in [False,True]:
        for ps in [None,[2]]:
            args=(grid,1,ps,grow,[2.2,3.1,7],16)
            assert capacity(*args)==oracle(*args)
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page(viewport=dict(width=375,height=850))
    p.goto((ROOT/'pages/section_view.html').as_uri()+'#paths')
    p.select_option('#pathCase',CASE)
    for cell,record in data['groups'].items():
        p.select_option('#boundaryLabel',cell)
        for key,curves in record['curves'].items():
            p.select_option('#boundaryPitch',key)
            for budget in [0,100,500]:
                p.locator('#boundaryBudget').fill(str(budget))
                lines=p.locator('#boundaryDistance p').all_text_contents()
                for line,curve in zip(lines,curves,strict=True):
                    n=max([0]+[n for x,n in curve if x<=budget*UNIT])
                    assert f'{n:,} reachable' in line and 'First sufficient' in line
    p.evaluate("atlasDistance.tif='wrong'")
    p.locator('#boundaryBudget').fill('42')
    assert 'unavailable' in p.inner_text('#boundaryDistance')
    browser.close()
print('PASS synthetic oracle and viewer',flush=True)
if '--source' in sys.argv:
    import amira_header
    js="const a=require('./src/amira_volume').decodeAmira(require('fs').readFileSync(0));process.stdout.write(Buffer.from(a.values))"
    source=fetch(CASE,'am')
    raw=subprocess.check_output(['node','-e',js],input=source,cwd=ROOT)
    grid=np.frombuffer(raw,np.uint8).reshape(amira_header.lattice(source)[::-1])  # grid size from the file header
    regions=ndi.find_objects(grid)
    for cell,codes in GROUPS.items():
        k=codes[cell]
        crop=grid[tuple(slice(max(0,s.start-25),s.stop+25) for s in regions[k-1])]
        for key,pitch in data['pitches'].items():
            for j,ps in enumerate([None,list(set(codes.values())-{k})]):
                assert oracle(crop,k,ps,k==84,pitch,500)==data['groups'][cell]['curves'][key][j]
    print('PASS independent Amira graph traversal')
