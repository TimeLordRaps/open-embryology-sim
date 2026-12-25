"""Check displayed ages and medians against the published tables, then repeat interpolation."""
import sys, pathlib; sys.path.insert(1, str(pathlib.Path(__file__).resolve().parent.parent / "src"))  # local modules live in src/
from local_data import derived_json, derived_bytes  # values not redistributed: data/derived/ (build_local_data.py)
import os
from io import BytesIO
from zipfile import ZipFile
import xml.etree.ElementTree as ET
from urllib.request import urlopen
import hashlib,json,fitz,numpy as np
from playwright.sync_api import sync_playwright
from brain_overlap import BASE,ROOT

raw=urlopen(BASE+'Table%20S6.docx',timeout=20).read(500000)
assert hashlib.sha256(raw).hexdigest()=='5a9a1aca02d62235c847da8c63d3b0a06491bb53657b0ac65b09653cf961fe86'
tree=ET.fromstring(ZipFile(BytesIO(raw)).read('word/document.xml'))
rows=[[''.join(c.itertext()) for c in r.findall('{*}tc')] for r in tree.findall('.//{*}tr')]
ages={int(w[:-1]):float(a.split('±')[0]) for labels,values in zip(rows[::2],rows[1::2])
      for w,a in zip(labels[1:],values[1:],strict=True)}
raw=urlopen('https://link.springer.com/content/pdf/10.1007/s00330-018-5938-5.pdf',timeout=45).read(3000000)
with fitz.open(stream=raw,filetype='pdf') as doc:
    text='\n'.join(p.get_text() for p in doc)
table=text.split('c. Ventricular Volume')[1].split('d. Brain Parenchymal Volume')[0]
values=table.split('97th\nSD\n')[1].replace('Table 2 (continued)','').split()
data=np.array(values,float).reshape(18,7)
assert np.array_equal(data[:,0],np.arange(19,37))
pairs=derived_json('brain_volume_pair.js')
def share(w,k):
    r=pairs[str(w)]
    return (r['tissue'] if k==0 else sum(r['regional']))/r['total']

with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    p=browser.new_page()
    p.goto((ROOT/'pages/serial_growth.html').as_uri())
    p.click('#rankPanel summary')
    p.click('#ventriclePanel summary')
    def read():
        return p.locator('#agePairRows tr').evaluate_all('rs=>rs.map(r=>Array.from(r.cells,c=>c.textContent))')
    assert p.locator('#jarvisVolumes thead th').all_text_contents()[1:]==[str(w) for w in range(26,37)]
    np.testing.assert_array_equal(np.array(p.locator('#jarvisVolumes td').all_text_contents(),float),data[7:,3])
    grid=read()
    assert len(grid)==13
    for w,row in enumerate(grid,26):
        assert row[:2]==[str(w),f'{ages[w]:.2f}']
        if w in (26,38):
            assert row[2:]==['—','—']
            continue
        for k in (0,1):
            baseline=np.interp(ages[w],[ages[w-1],ages[w+1]],[share(w-1,k),share(w+1,k)])
            assert abs(float(row[k+2][:-1])-100*(share(w,k)-baseline)/baseline)<.00501
    print(grid[8:11])
    p.evaluate("volumePair[35].pin='bad'")
    p.select_option('#rankGap','2')
    changed=read()
    assert all(row[2:]==['UNKNOWN']*2 for row in changed[8:11])
    assert changed[:8]==grid[:8] and changed[11:]==grid[11:]
    browser.close()
print('PASS source ages, 11 published medians, 22 adjusted deviations and dependency failure')
