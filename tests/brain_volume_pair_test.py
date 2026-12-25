"""Recheck source counts and browser calculations using independent image histograms."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
import gzip,hashlib
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
import nibabel as nib
from brain_overlap import BASE
from brain_time_test import root,json,np,manifest

from brain_overlap import fetch
dictionary=fetch(BASE+'label_names/all_labels.csv','b948a509c143fbf0bc2fcc389afafa5143d198f7276b908d7d7a5f476cffaf68')
names=dict(line.split(chr(9),1) for line in dictionary.decode().splitlines() if line)
assert [names[str(i)] for i in (49,50)]==['Lateral Ventricle left','Lateral Ventricle right']
pairs=derived_json('brain_volume_pair.js')
expected={}
for w in range(26,39):
    row=pairs[str(w)]
    images=[]
    for kind,key in [('tissue','pin'),('all','companion')]:
        with urlopen(BASE+f'Atlas_{w}w_{kind}_labels.nii.gz',timeout=20) as handle:
            data=handle.read(4000000)
        assert hashlib.sha256(data).hexdigest()==row[key]
        images.append(nib.as_closest_canonical(nib.Nifti1Image.from_bytes(gzip.decompress(data))))
    a,b=images
    np.testing.assert_allclose(a.affine,b.affine,rtol=0,atol=1e-5)
    for code,sign in [(49,-1),(50,1)]:
        centre=np.argwhere(np.asarray(b.dataobj)==code).mean(axis=0)
        assert sign*nib.affines.apply_affine(b.affine,centre)[0]>0
    unit=abs(np.linalg.det(a.affine[:3,:3]))/1000
    codes=np.asarray(a.dataobj).astype(int)*88+np.asarray(b.dataobj).astype(int)
    hist=np.bincount(codes.ravel(),minlength=880).reshape(10,88)
    counts=[hist[5].sum(),hist[:,49].sum(),hist[:,50].sum(),hist[:,49:51].sum(),hist[5,49:51].sum(),hist[1:].sum()]
    assert counts==[row['tissue'],*row['regional'],sum(row['regional']),row['shared'],row['total']]
    expected[w]=np.array(counts)*unit

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((root/'pages/serial_growth.html').as_uri())
    p.click('#rankPanel summary')
    p.click('#ventriclePanel summary')
    def table():
        return p.locator('#volumePairRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    rows=table()
    assert len(rows)==13
    for w,cells in enumerate(rows,26):
        assert cells[0]==str(w) and len(cells)==9
        np.testing.assert_allclose(np.array(cells[1:7],float),expected[w],atol=.000501,rtol=0)
        if w in (26,38):
            assert cells[-2:]==['—','—']
        else:
            for key,cell in zip([0,3],cells[-2:]):
                shares=[expected[i][key]/expected[i][-1] for i in range(w-1,w+2)]
                midpoint=np.mean(shares[::2])
                assert abs(float(cell[:-1])-100*(shares[1]-midpoint)/midpoint)<.00501
        if w in (34,35,36): print(cells)
    def lateral():
        return p.locator('#lateralRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    sides=lateral()
    assert len(sides)==13
    ages=np.array([26.04,26.95,28.05,28.97,29.96,30.94,31.89,33.04,33.77,34.98,36.11,36.82,37.66])
    for i,cells in enumerate(sides):
        w=i+26
        assert cells[0]==str(w) and cells[3]==rows[i][4]
        assert cells[4]=={26:'3.29',30:'3.99',34:'4.60',38:'5.14'}.get(w,'—')
        if w in (26,38):
            assert cells[1:3]==['—','—']
            continue
        for k in (1,2):
            shares=[expected[j][k]/expected[j][-1] for j in (w-1,w,w+1)]
            baseline=np.interp(ages[i],ages[[i-1,i+1]],shares[::2])
            assert abs(float(cells[k][:-1])-100*(shares[1]-baseline)/baseline)<.00501
    print(sides[8:11])
    p.evaluate("brainWeeks[35].centres[49][0]=80")
    p.select_option('#rankGap','4')
    changed=lateral()
    assert all(r[1:3]==['UNKNOWN']*2 for r in changed[8:11])
    assert changed[9][3:]==sides[9][3:] and changed[7]==sides[7] and changed[11]==sides[11]
    p.evaluate("volumePair[35].companion='wrong'")
    p.select_option('#rankGap','2')
    broken=table()
    assert broken[9][1:]==['UNKNOWN']*8
    for i in (8,10):
        assert broken[i][1:7]==rows[i][1:7] and broken[i][-2:]==['UNKNOWN']*2
    assert broken[7]==rows[7] and broken[11]==rows[11]
    browser.close()
print('PASS 26 map reads, 13 volume rows, 44 deviations, side orientation and local evidence failure')
