"""Three tissue cells and one finite reservoir, checked by a matrix exponential."""
import json
import subprocess
import numpy as np
from scipy.linalg import expm

script="""
const {diffuseField,compareTransportGrid}=require('./src/voxel_transport');
const assert=require("node:assert/strict");
const law={rates:[.4,.1,.2],exchange:[0,.6,.6],reservoir:2,volume:1.5};
const args=[[1,3,.2],[1,1,1],[3,1,1],[1,1,1],[1,.25,.25],2,law];
const runs=[1,2,4].map(n=>{
 const samples=[];
 const r=diffuseField(...args,"heun",n,1,(s,t,c,k,a,b,v)=>samples.push([t,...c,k,a,b,v]));
 assert(Math.abs(r.combinedResidual)<1e-13);
 return samples;
});
assert(compareTransportGrid(...args,"heun",1).maximum>0);
for(const volume of [-1,0,NaN,Infinity])
 assert.throws(()=>diffuseField(...args.slice(0,-1),{...law,volume}),RangeError);
assert.throws(()=>diffuseField(...args.slice(0,-1),{...law,exchange:[0,.3,.6]}),RangeError);
for(const volume of [.001,1,1000]){
 for(const [initial,reservoir] of [[0,3],[3,0],[2,2]]){
   const trial=diffuseField([initial],[1],[1,1,1],[1,1,1],0,2,
     {rates:[0],exchange:[.6],reservoir,volume});
   const expected=initial+(reservoir-initial)*volume/(1+volume)*(1-Math.exp(-1.2*(1+1/volume)));
   assert(Math.abs(trial.field[0]-expected)<1e-12);
   assert(Math.abs(trial.remaining+trial.reservoirRemaining-.001*(initial+volume*reservoir))<1e-12);
 }
}
console.log(JSON.stringify(runs));
"""
runs=json.loads(subprocess.check_output(["node","-e",script]))
# First three entries are concentrations, fourth is reservoir concentration.
# Last three integrate consumption, incoming and outgoing terms per cell volume.
A=np.zeros((7,7))
A[:4,:4]=[[-.8,.4,0,0],[.4,-1.35,.25,.6],[0,.25,-1.05,.6],[0,.4,.4,-.8]]
A[4,:3]=[.4,.1,.2]
A[5,3]=1.2
A[6,1:3]=.6
errors=[]
for samples in runs:
    worst=0
    for t,x,y,z,k,a,b,v in samples:
        exact=expm(A*t)@np.array([1,3,.2,2,0,0,0])
        actual=[x,y,z,v/.0015,k/.001,a/.001,b/.001]
        assert abs(.001*(x+y+z)+v+k-.0072)<1e-13
        assert abs(.003-v-a+b)<1e-13
        worst=max(worst,float(np.max(abs(exact-actual))))
    errors.append(worst)
print("Maximum concentration-equivalent errors",errors)
assert errors[0]<.002 and all(3.5<a/b<4.5 for a,b in zip(errors,errors[1:]))


# Throughflow introduces an affine inlet and a time-dependent outlet.
flow_script="""
const {diffuseField,compareTransportGrid}=require('./src/voxel_transport');
const assert=require("node:assert/strict");
const law={rates:[.4,.1,.2],exchange:[0,.6,.6],reservoir:2,volume:1.5,flow:.75,inlet:2.8};
const args=[[1,3,.2],[1,1,1],[3,1,1],[1,1,1],[1,.25,.25],2,law];
for(const bad of [{volume:null},{flow:-1},{inlet:4},{flow:NaN},{inlet:Infinity}])
 assert.throws(()=>diffuseField(...args.slice(0,-1),{...law,...bad}),RangeError);
assert(compareTransportGrid(...args,"heun",1).maximum>0);
for(const flow of [0,1e-9,1,100]){
 const r=diffuseField([1],[1],[1,1,1],[1,1,1],0,2,
  {rates:[0],exchange:[0],reservoir:.5,volume:2,flow,inlet:2});
 const expected=2-1.5*Math.exp(-flow);
 assert(Math.abs(r.reservoirRemaining-.002*expected)<1e-14);
 assert(Math.abs(r.flowOut-(r.flowIn+.001-r.reservoirRemaining))<1e-13);
 assert.equal(r.field[0],1);
}
console.log(JSON.stringify([1,2,4].map(n=>{
 const samples=[];
 diffuseField(...args,"heun",n,1,(s,t,c,k,a,b,v,input,output)=>samples.push([t,...c,k,a,b,v,input,output]));
 return samples;
})));
"""
flow_runs=json.loads(subprocess.check_output(["node","-e",flow_script]))
B=np.zeros((10,10))
B[:7,:7]=A
B[3,3]-=.75/1.5
B[3,9]=.75*2.8/1.5
B[7,9]=.75*2.8
B[8,3]=.75
errors=[]
for samples in flow_runs:
    worst=0
    for t,x,y,z,k,a,b,v,inlet,outlet in samples:
        exact=expm(B*t)@np.array([1,3,.2,2,0,0,0,0,0,1])
        observed=[x,y,z,v/.0015,k/.001,a/.001,b/.001,inlet/.001,outlet/.001]
        assert abs(.001*(x+y+z)+v+k+outlet-inlet-.0072)<1e-13
        assert abs(.003+inlet-outlet-v-a+b)<1e-13
        worst=max(worst,float(np.max(abs(exact[:9]-observed))))
    errors.append(worst)
print("Throughflow maximum concentration-equivalent errors",errors)
assert errors[0]<.002 and all(3.5<a/b<4.5 for a,b in zip(errors,errors[1:]))
