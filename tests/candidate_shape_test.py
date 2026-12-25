"""Compare normalized principal spreads against independent solid-cell moments."""
import os
import itertools, json, subprocess
from pathlib import Path
import numpy as np

rng=np.random.default_rng(312)
jobs=[]
expected=[]
def add(a,h):
    jobs.append([a.shape[::-1],a.ravel().tolist(),h.tolist()])
    p=np.argwhere(a)[:,::-1]*h
    p-=p.mean(axis=0)
    covariance=p.T@p/len(p)+np.diag(h**2)/12
    lengths=np.sqrt(np.linalg.eigvalsh(covariance)[::-1])
    expected.append(lengths/lengths[0])

mask=(rng.random((6,9,14))>.85).astype(int)
spacing=np.array([2.,3.,7.])
for perm in itertools.permutations(range(3)):
    for scale in (1e-4,1.,1e4):
        add(mask.transpose(perm)[::-1],spacing[::-1][list(perm)][::-1]*scale)
add(np.ones((1,1,1),int),spacing)
add(np.ones((3,7,11),int),spacing)
add(np.ones((2,2,2),int),np.ones(3))
for _ in range(40):
    add(rng.integers(0,2,size=(5,8,9)),rng.uniform(.2,10,3))

script="""
const {candidateShapes,centroids}=require('./src/landmark');
const cases=JSON.parse(require('fs').readFileSync(0));
const result=cases.map(([dims,values,h])=>{
 const a=Uint8Array.from(values),counts=new Uint32Array(256);
 for(const id of a)counts[id]++;
 const centers=centroids(a,dims,h,counts);
 return candidateShapes(a,dims,h,counts,centers)[1];
});
console.log(JSON.stringify(result));
"""
actual=json.loads(subprocess.check_output(["node","-e",script],cwd=Path(__file__).parent.parent,input=json.dumps(jobs).encode()))
np.testing.assert_allclose(actual,expected,atol=1e-12,rtol=0)
np.testing.assert_allclose(actual[:18],np.tile(actual[0],(18,1)),atol=1e-12,rtol=0)
np.testing.assert_allclose(actual[19],[1,21/22,21/22],atol=1e-12,rtol=0)
print("PASS",len(actual),"solid-cell shape checks")

# A label without relative spacing must not acquire shape estimates from display defaults.
from playwright.sync_api import sync_playwright
header="""# AmiraMesh BINARY-LITTLE-ENDIAN 2.1
define Lattice 2 2 2
Parameters {
    Materials {
        Shell {
            Id 1
        }
    }
    CoordType "uniform"
}
Lattice { byte Labels } @1(HxByteRLE,10)

# Data section follows
@1
"""
with sync_playwright() as driver:
    browser=driver.chromium.launch(channel=None if os.environ.get("SIM_TEST_BROWSER")=="bundled" else os.environ.get("SIM_TEST_BROWSER","msedge"),headless=True)
    page=browser.new_page()
    page.goto((Path(__file__).parent.parent/"pages/anatomy.html").as_uri())
    page.click("#compare")
    for i in range(2):
        page.locator("#specimens input").nth(i).set_input_files({
            "name":"test.am","mimeType":"application/octet-stream",
            "buffer":header.encode()+bytes([136]+[1]*8+[0,10])})
    page.select_option("#common","Shell",timeout=3000)
    page.locator("#candidateEvidence").wait_for(timeout=3000)
    assert page.inner_text("#candidateSources").count("Shape unknown")==2
    assert page.locator(".shapeBars").count()==0
    browser.close()
print("PASS absent spacing")
# Missing phases and a vanished smoothed label cannot imply a stable ordering.
subprocess.run(["node","-e",r"""
const assert=require("node:assert/strict");
const {gridShapes,shapeOffsets,shapeRange,shapeOrder}=require('./src/landmark');
const {boundaryStress}=require('./src/adjacency');
const dims=[5,5,5],h=[1,2,3],data=new Uint8Array(125);
data[62]=1;
const original=gridShapes(data,dims,h)[1];
const phases=shapeOffsets(data,dims,h).map(rows=>rows[1]);
let smoothed;
boundaryStress(data,dims,filtered=>{smoothed=gridShapes(filtered,dims,h)[1]});
assert.equal(smoothed,null);
assert.equal(data[62],1);
assert.equal(phases.filter(Boolean).length,1);
const missing=shapeRange(original,phases,original);
assert.equal(missing.status,"UNKNOWN");
const repeated=Array(8).fill(original);
assert.equal(shapeRange(original,repeated,null).status,"UNKNOWN");
const solid=shapeRange(original,repeated,original);
assert.deepEqual(shapeOrder(missing,solid),["unknown","unknown"]);
assert.deepEqual(shapeOrder(solid,solid),["overlap or tie","overlap or tie"]);
const altered=shapeRange(original,repeated,[1,.9,.8]);
assert.deepEqual(shapeOrder(solid,altered),["overlap or tie","overlap or tie"]);
const other=shapeRange([1,.9,.8],Array(8).fill([1,.9,.8]),[1,.9,.8]);
assert.deepEqual(shapeOrder(solid,other),["A lower","A lower"]);
assert.deepEqual(shapeOrder(other,solid),["B lower","B lower"]);
"""],cwd=Path(__file__).parent.parent,check=True)
print("PASS missing offsets, smoothing loss, overlap and reversal")
