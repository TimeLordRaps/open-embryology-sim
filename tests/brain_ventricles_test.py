"""Independent full-grid sampling, alternate nearest-neighbour search and viewer checks."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import resolve  # licence-uncleared values: data/derived/ (build_local_data.py)
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
import os
from itertools import product
import json
import numpy as np
from scipy.ndimage import distance_transform_edt, maximum_filter, minimum_filter, center_of_mass
from scipy.spatial.distance import cdist
from playwright.sync_api import sync_playwright
from brain_time_test import template,root

def load(file):
    return json.loads(resolve(file).read_text().split('=',1)[1].strip()[:-1])

records=load('src/brain_ventricles_data.js')['records']
sectors=load('src/brain_sectors_data.js')['records']['1']
cross=np.indices((3,3,3))
cross=np.abs(cross-1).sum(axis=0)<=1
def points(mask):
    return np.argwhere(mask & ~minimum_filter(mask,footprint=cross))-center_of_mass(mask)

for w in range(26,38):
    row=records[str(w)]
    bins=sectors[str(w)]['sectors']['5']
    np.testing.assert_allclose(row['gaps'][0],sum(n*d for n,d in bins)/sum(n for n,d in bins),rtol=0,atol=1e-10)

def flood(mask,stats):
    remaining=set(map(tuple,np.argwhere(mask).tolist()))
    assert len(remaining)==stats['total']
    groups=[]
    while remaining:
        group=[remaining.pop()]
        for z,y,x in group:
            for point in ((z-1,y,x),(z+1,y,x),(z,y-1,x),(z,y+1,x),(z,y,x-1),(z,y,x+1)):
                if point in remaining:
                    remaining.remove(point)
                    group.append(point)
        groups.append(group)
    main=max(groups,key=len)
    assert len(groups)==stats['parts'] and len(main)==stats['kept']
    out=np.zeros_like(mask)
    out[tuple(np.array(main).T)]=True
    return out

from brain_ventricles import dominant
with np.testing.assert_raises(ValueError):
    dominant(np.eye(3,dtype=bool))
for w in (33,34,35):
    row=records[str(w)]
    a,b=template(w)==5,template(w+1)==5
    x=points(a)@row['rotation']
    field=distance_transform_edt(b)-distance_transform_edt(~b)
    cases=[b,minimum_filter(b,footprint=cross),maximum_filter(b,footprint=cross)]
    for flags in list(product([0,1],repeat=3))[1:]:
        total=sum(np.roll(field,offset,axis=(0,1,2)) for offset in product(*(range(f+1) for f in flags)))
        cases.extend([total>1e-12,total>=-1e-12])
    primary=flood(a,row['origin'])
    reduced=points(primary)@row['rotation']
    for mask,expected,stats in zip(cases,row['gaps'],row['regions'],strict=True):
        target=flood(mask,stats)
        fitted=reduced*(target.sum()/primary.sum())**(1/3)
        distances=np.concatenate([cdist(block,fitted).min(1) for block in np.array_split(points(target),32)])
        np.testing.assert_allclose(distances.mean()*row['step'],stats['gap'],rtol=0,atol=1e-10)
        moved=x*(mask.sum()/a.sum())**(1/3)
        y=points(mask)
        d=np.concatenate([cdist(block,moved).min(1) for block in np.array_split(y,32)])
        np.testing.assert_allclose(d.mean()*row['step'],expected,rtol=0,atol=1e-10)
    print(w,'passed',flush=True)

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    page.goto((root/'pages/serial_growth.html').as_uri())
    page.click('#rankPanel summary')
    page.click('#ventriclePanel summary')
    def rows():
        return page.locator('#ventricleRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    grid=rows()
    assert len(grid)==12
    for w,cells in enumerate(grid,26):
        g=records[str(w)]['gaps']
        count='—' if w==26 else str(sum(b>a for a,b in zip(records[str(w-1)]['gaps'][3:],g[3:])))+' / 14'
        assert cells==[f'{w} → {w+1}',f'{g[0]:.3f}',f'{min(g[3:]):.3f} – {max(g[3:]):.3f}',count,f'{g[1]:.3f}',f'{g[2]:.3f}']
    def details():
        return page.locator('#fragmentRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    detail=details()
    assert len(detail)==12
    for w,cells in enumerate(detail,26):
        r=records[str(w)]
        a,b=r['origin'],r['regions'][0]
        peak=max(abs(t['gap']-v) for t,v in zip(r['regions'][3:],r['gaps'][3:]))
        rises='—' if w==26 else str(sum(t['gap']>s['gap'] for t,s in zip(r['regions'][3:],records[str(w-1)]['regions'][3:])))+' / 14'
        assert cells==[f'{w} → {w+1}',f"{a['parts']} → {b['parts']}",f"{a['total']-a['kept']} → {b['total']-b['kept']}",f"{b['gap']:.4f}",f'{peak:.4f}',rises],cells
    page.evaluate('ventricleAtlas.records[33].regions[0].kept=0')
    page.select_option('#rankGap','2')
    assert details()[7][1:]==['UNKNOWN']*5 and details()[8][-1]=='UNKNOWN' and rows()==grid
    page.evaluate('ventricleAtlas.records[34].gaps[3]=NaN')
    page.select_option('#rankGap','4')
    changed=rows()
    assert changed[8][1:]==['UNKNOWN']*5 and changed[9][3]=='UNKNOWN'
    assert changed[10:]==grid[10:]
    browser.close()
print('PASS 12 baseline checks, 102 direct distances, 24 browser rows and invalid evidence handling')
