"""Check synthetic diffusivity reassignment against independent morphology."""
import json
import subprocess
import numpy as np
from scipy.ndimage import binary_dilation

rng=np.random.default_rng(2026)
cases=[]
for shape in [(1,1,2),(1,7,8),(9,8,7),(7,1,8),(3,3,3)]:
    for _ in range(8):
        labels=rng.integers(0,5,shape)
        # zero and label 4 are excluded
        mask=(labels>0)&(labels<4)
        cases.append((labels,mask))
cases.append((np.array([[[1,2]]]),np.ones((1,1,2),bool)))
args=[[a.ravel().tolist(),m.ravel().tolist(),a.shape[::-1]] for a,m in cases]
script="""
const {boundaryVariants,compareBoundary}=require('./src/voxel_transport');
const cases=JSON.parse(require("fs").readFileSync(0,"utf8"));
const results=cases.map(([v,m,d])=>{
 const initial=v.map((n,i)=>m[i]?(n===1?1:3):0);
 const solve=(a,b)=>compareBoundary(v,m,d,[1,2,3],1,initial,a,b,.01,0,"euler",1,()=>{});
 try{
  const {inner,outer}=boundaryVariants(v,m,d,1);
  const trial=solve(1,.25);
  if(solve(1,1).maximum!==0)throw Error("Equal coefficients changed solution");
  return [[...inner],[...outer],trial];
 }catch(e){
  if(e.message!=="No included face crosses the selection.")throw e;
  return null;
 }
});
console.log(JSON.stringify(results));
"""
results=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode()))
for (labels,mask),result in zip(cases,results,strict=True):
    selected=labels==1
    other=mask&~selected
    inner=selected&binary_dilation(other)
    outer=other&binary_dilation(selected)
    if not inner.any():
        assert result is None
        continue
    i,o,r=result
    np.testing.assert_array_equal(i,inner.ravel())
    np.testing.assert_array_equal(o,outer.ravel())
    assert r["contractedCells"]==np.count_nonzero(selected&~inner)
    assert r["expandedCells"]==np.count_nonzero(selected|outer)
    # Compute the one-step gain in the original selection by counting only
    # crossing faces. Each has uniform diffusivity after either change.
    gain=0
    for axis,length in enumerate([3,2,1]):
        a=np.moveaxis(selected,axis,0)
        b=np.moveaxis(other,axis,0)
        gain+=np.count_nonzero((a[1:]&b[:-1])|(a[:-1]&b[1:]))*.02/length**2
    for key,D in [("contracted",.25),("expanded",1)]:
        expected=(selected.sum()+gain*D)*.006
        np.testing.assert_allclose(r["originalRegionAttomoles"][key],expected,rtol=1e-13)
assert results[-1][2]["contractedCells"]==0 and results[-1][2]["expandedCells"]==2
print(len(results),"cases including",results.count(None),"without shared faces")

