"""Independent matrix exponential for heterogeneous reaction and diffusion."""
import json
import subprocess
import numpy as np
from scipy.linalg import expm

script="""
const {diffuseField,compareTransportGrid}=require('./src/voxel_transport');
const assert=require('node:assert/strict');
const args=JSON.parse(require('fs').readFileSync(0,'utf8'));
const results=[1,2,4,8].map(n=>{
 const samples=[];
 const r=diffuseField(...args,'heun',n,1,(step,t,field,used)=>samples.push([t,[...field],used]));
 return {samples,steps:r.steps};
});
assert(compareTransportGrid(...args,'heun',1).maximum>0);
for(const bad of [[1],[-1,0],[NaN,1],[0,Infinity],null])
 assert.throws(()=>diffuseField([1,3],[1,1],[2,1,1],[1,1,1],1,1,bad),RangeError);
const sealed=diffuseField([1,3],[1,1],[2,1,1],[1,1,1],0,60,[1,0]);
assert(Math.abs(sealed.field[0]/Math.exp(-60)-1)<1e-12);
assert.equal(sealed.field[1],3);
console.log(JSON.stringify(results));
"""
shape=(2,3,4)
z,y,x=np.indices(shape)
mask=(x+y+z)!=2
rates=np.where(x<2,.7,.03)
initial=np.where(mask,np.where(x<2,1.,3.),0.)
spacing=[.8,1.25,1.5]
D=np.where(y==0,.25,1.)
matrix=np.zeros((mask.size,mask.size))
for p in np.ndindex(shape):
    if not mask[p]: continue
    i=np.ravel_multi_index(p,shape)
    for axis,step in enumerate(spacing[::-1]):
        q=list(p)
        q[axis]+=1
        if q[axis]>=shape[axis] or not mask[tuple(q)]: continue
        j=np.ravel_multi_index(tuple(q),shape)
        matrix[i,j]=matrix[j,i]=2/(1/D[p]+1/D[tuple(q)])/step**2
matrix-=np.diag(matrix.sum(axis=1)+rates.ravel())
args=[initial.ravel().tolist(),mask.ravel().tolist(),shape[::-1],spacing,D.ravel().tolist(),2.,rates.ravel().tolist()]
runs=json.loads(subprocess.check_output(["node","-e",script],input=json.dumps(args).encode()))
errors=[]
factor=np.prod(spacing)*.001
for run in runs:
    used=0
    for t,field,consumed in run["samples"]:
        expected=expm(matrix*t)@initial.ravel()
        assert np.min(field)>=0 and consumed>=used
        used=consumed
        np.testing.assert_allclose(np.sum(field)*factor+consumed,initial.sum()*factor,atol=1e-13,rtol=0)
        assert np.max(abs(expected-field))<.02
    errors.append(float(np.max(abs(expected-field))))
print("Endpoint maximum errors",errors)
assert all(3.5<a/b<4.5 for a,b in zip(errors,errors[1:]))


# The same phenotype field must remain fixed when transport boundaries move.
subprocess.run(["node","-e","""
const {registrationTransport}=require('./src/voxel_transport');
const {checkLandmarkPairs}=require('./src/landmark');
const assert=require("node:assert/strict");
const dims=[4,4,4], spacing=[1,1,1];
const text=["fit 0 0 0 0 0 0","fit 3 0 0 3 0 0","fit 0 3 0 0 3 0",
 "fit 0 0 3 0 0 3","check 2 2 2 2 2 2"].join("\\n");
const fit=checkLandmarkPairs(text,dims,spacing);
const labels=Array.from({length:64},(_,i)=>1+i%2);
const rates=labels.map(v=>v===1?.2:.6);
const r=registrationTransport(labels,labels,dims,1,new Set([0]),fit,1,.3,2,rates,"heun",1,()=>{});
assert.equal(r.maximum,0);
assert.equal(r.steps,52);
assert(r.records.every(row=>Math.abs(row.residualAttomoles)<1e-12));
"""],check=True)
