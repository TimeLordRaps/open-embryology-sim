"""Affine two-cell reaction and diffusion with separate integral balances."""
import json
import subprocess
import numpy as np
from scipy.linalg import expm

script="""
const assert=require("node:assert/strict");
const {diffuseField,compareTransportGrid}=require('./src/voxel_transport');
const source={rates:[.4,.1],exchange:[0,.6],reservoir:3};
const args=[[1,3],[1,1],[2,1,1],[1,1,1],[1,.25],2,source];
const trials=[1,2,4].map(n=>{
 const samples=[];
 const report=diffuseField(...args,"heun",n,1,(s,t,c,k,a,b)=>samples.push([t,...c,k,a,b]));
 return {report,samples};
});
assert(compareTransportGrid(...args,"heun",1).maximum>0);
for(const bad of [{exchange:[1]}, {rates:[1]}, {exchange:[0,-1]}, {reservoir:NaN},{reservoir:4}]){
 assert.throws(()=>diffuseField(...args.slice(0,-1),{...source,...bad}),RangeError);
}
const cell=(initial,k,e,r)=>diffuseField([initial],[1],[1,1,1],[2,3,4],0,10,
 {rates:[k],exchange:[e],reservoir:r});
const empty=cell(0,0,.5,2);
assert(Math.abs(empty.field[0]-2*(1-Math.exp(-5)))<1e-13);
const steady=cell(2,.25,.5,3);
assert(Math.abs(steady.field[0]-2)<1e-13);
assert(Math.abs(steady.consumed-.12)<1e-13);
assert(Math.abs(steady.supplied-.36)<1e-13);
assert(Math.abs(steady.returned-.24)<1e-13);
console.log(JSON.stringify(trials));
"""
runs=json.loads(subprocess.check_output(["node","-e",script]))
# State = concentrations, integrated consumption, inflow, return, constant.
A=np.zeros((6,6))
A[:2,:2]=[[-.8,.4],[.4,-1.1]]
A[1,5]=1.8
A[2,:2]=[.4,.1]
A[3,5]=1.8
A[4,1]=.6
errors=[]
for run in runs:
    worst=0
    for t,x,y,used,supplied,returned in run["samples"]:
        reference=expm(t*A)@np.array([1,3,0,0,0,1])
        observed=np.array([x,y,used*1000,supplied*1000,returned*1000])
        worst=max(worst,float(abs(observed-reference[:5]).max()))
        assert abs(.001*(x+y-4)+used+returned-supplied)<1e-13
    errors.append(worst)
print("Maximum errors across fields and integrated terms per unit volume",errors)
assert errors[0]<.002 and all(3.5<a/b<4.5 for a,b in zip(errors,errors[1:]))

