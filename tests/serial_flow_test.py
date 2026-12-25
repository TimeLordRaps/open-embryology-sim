"""Independent coupled tissue, two-stage flow and cumulative transfer reference."""
import json
import subprocess
import numpy as np
from scipy.linalg import expm

script="""
const {diffuseField,compareTransportGrid}=require('./src/voxel_transport');
const assert=require("node:assert/strict");
const data=[];
for(const downstream of [[0,0,1],[0,1,0]]){
 const law={rates:[.4,.1,.2],exchange:[0,.6,.6],reservoir:2,volume:3,flow:.75,inlet:2.8,downstream};
 const args=[[1,3,.2],[1,1,1],[3,1,1],[1,1,1],[1,.25,.25],2,law];
 for(const bad of [{volume:null},{downstream:[0,1]},{downstream:[0,2,1]}])
   assert.throws(()=>diffuseField(...args.slice(0,-1),{...law,...bad}),RangeError);
 assert(compareTransportGrid(...args,'heun',1).maximum>0);
 data.push([1,2,4].map(n=>{
   const samples=[];
   const r=diffuseField(...args,"heun",n,1,(s,t,c,k,a,b,v,input,output,p)=>
     samples.push([t,...c,p.upstream,p.downstream,p.transferred,k,input,output]));
   assert(Math.abs(r.combinedResidual)<1e-12);
   return samples;
 }));
}
for(const x of [0,1e-10,.001,1,100]){
 const r=diffuseField([1],[1],[1,1,1],[1,1,1],0,1,
  {rates:[0],exchange:[0],reservoir:0,volume:2,flow:x,inlet:1,downstream:[0]});
 assert(Math.abs(r.stageAttomoles.upstream/.001-(1-Math.exp(-x)))<1e-12);
 assert(Math.abs(r.stageAttomoles.downstream/.001-(1-(1+x)*Math.exp(-x)))<1e-12);
}
console.log(JSON.stringify(data));
"""
data=json.loads(subprocess.check_output(["node","-e",script]))
for direction,runs in enumerate(data):
    # Three tissue concentrations, two fluid concentrations, integrated
    # interstage transfer, consumption, inflow, outflow and a constant.
    A=np.zeros((10,10))
    A[:3,:3]=[[-.8,.4,0],[.4,-1.35,.25],[0,.25,-1.05]]
    for tissue,stage in [(1,3+direction),(2,4-direction)]:
        A[tissue,stage]=.6
        A[stage,tissue]=.4
        A[stage,stage]=-.9
    A[3,9]=.5*2.8
    A[4,3]=.5
    A[5,3]=.75
    A[6,:3]=[.4,.1,.2]
    A[7,9]=.75*2.8
    A[8,4]=.75
    errors=[]
    for samples in runs:
        worst=0
        for t,x,y,z,u,v,transfer,k,inlet,outlet in samples:
            exact=expm(A*t)@np.array([1,3,.2,2,2,0,0,0,0,1])
            actual=[x,y,z,u/.0015,v/.0015,transfer/.001,k/.001,inlet/.001,outlet/.001]
            worst=max(worst,float(np.max(abs(exact[:9]-actual))))
            assert abs(.001*(x+y+z)+u+v+k+outlet-inlet-.0102)<1e-13
        errors.append(worst)
    print("Direction",direction,"maximum concentration-equivalent errors",errors)
    assert errors[0]<.002 and all(3.5<a/b<4.5 for a,b in zip(errors,errors[1:]))

