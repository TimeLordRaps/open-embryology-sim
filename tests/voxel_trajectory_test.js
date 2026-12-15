"use strict";
const assert=require("node:assert/strict");
const {diffuseField}=require("../src/voxel_transport");
// The two equal cells have an antisymmetric diffusion mode of rate 2.
for(const method of ["euler","heun"])for(const steps of [7,32,79,1024]){
 const args=[[1,3],[1,1],[2,1,1],[1,1,1],1,1,.3,method,1,steps];
 const samples=[];
 const result=diffuseField(...args,(step,time,field)=>{
   samples.push({step,time,values:[...field]});
   field.fill(NaN);
 });
 assert.deepEqual(result,diffuseField(...args));
 assert.equal(samples.length,Math.min(steps,32)+1);
 const ratio=1-2/steps+(method==="heun"?2/steps**2:0);
 for(const [i,{step,time,values}] of samples.entries()){
   assert.equal(time,step/steps);
   if(i)assert(step>samples[i-1].step);
   for(const j of [0,1]){
     const expected=(2+(j?1:-1)*ratio**step)*Math.exp(-.3*time);
     assert(Math.abs(values[j]-expected)<1e-12);
   }
 }
 assert.deepEqual(samples.at(-1).values,[...result.field]);
}
const zero=[];
diffuseField([1],[1],[1,1,1],[1,1,1],1,0,.3,"heun",4,1,(s,t,a)=>zero.push([s,t,...a]));
assert.deepEqual(zero,[[0,0,1]]);
console.log("Eight trajectories and zero-duration case passed");
{
 const {adaptiveStation}=require("../src/voxel_transport");
 const args=[[1,1,0],[2,1,0],[3,1,1],[24,24,144],2,[1,0,0],32];
 const baseline=adaptiveStation(...args),frames=[];
 const observed=adaptiveStation(...args,(step,values)=>{
   frames.push([step,...values]);
   values.fill(NaN);
 });
 assert.deepEqual(observed,baseline);
 assert.equal(frames.length,17);
 assert.deepEqual(frames[0],[0,1,1,0]);
 assert.deepEqual(frames.at(-1),[32,...baseline.mean]);
 assert.ok(frames.every(([step,a,b,c],i)=>step===i*2&&a>0&&b>0&&c===0));
 console.log("PASS adaptive snapshots, masking and isolation");
}
