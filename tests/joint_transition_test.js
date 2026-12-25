"use strict";
const assert=require("node:assert/strict");
const {jointModels,modelReplay}=require("../src/joint_models");
const {jointBatch,jointCohortData}=require("../src/joint_cohort");
const {interval}=require("../src/velocity");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,spread:3,noise:3,
 headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8,...jointBatch(73,1)};
const transition={after:26,persistence:.8};
for(const t of [{after:25,persistence:.2},{after:38,persistence:0},{after:22,persistence:2}])
 assert.throws(()=>jointModels({...base,transition:t}),RangeError);
for(const retention of [-1,1.1,NaN,null])assert.throws(()=>jointModels({...base,retention}),RangeError);
const original=jointCohortData(base).model;
assert.deepEqual(original.paths,jointCohortData({...base,transition:{after:26,persistence:-.8}}).model.paths);
const changed=jointCohortData({...base,transition}).model;
for(const [i,path] of changed.paths.entries()){
 const other=original.paths[i];
 assert.deepEqual(path.slice(0,2),other.slice(0,2));
 for(const [m,metric] of original.metrics.entries()){
   function z(p,j){
     const end=original.linked[j].week;
     const ref=interval(metric,end-4,end);
     return ((p[j][m]-p[j-1][m])/4-ref.mean)/ref.spread;
   }
   for(let j=2;j<path.length;j++){
     // Both signs have the same innovation scale.
     const expected=.8*z(path,j-1)+z(other,j)+.8*z(other,j-1);
     assert.ok(Math.abs(z(path,j)-expected)<1e-10);
   }
 }
}
for(let batch=1;batch<=5;batch++){
 const inputs={...base,...jointBatch(73,batch)};
 const stable=jointModels(inputs),shift=jointModels({...inputs,transition});
 assert.deepEqual(stable.weeks.slice(0,2),shift.weeks.slice(0,2));
 for(const key of ["predictions","before","recentBefore","adaptive","discounted","fixed"])
   assert.deepEqual(stable.example.rows[2][key],shift.example.rows[2][key]);
 assert.notDeepEqual(stable.example.rows[2].after,shift.example.rows[2].after);
 for(const row of modelReplay({...inputs,retention:1},shift.example.scans))
   assert.deepEqual(row.adaptive,row.discounted);
 for(const row of modelReplay({...inputs,retention:0},shift.example.scans)){
   const likelihood=row.evidence.map(x=>Math.exp(x));
   const sum=likelihood.reduce((x,y)=>x+y);
   row.recentAfter.forEach((w,i)=>assert.ok(Math.abs(w-likelihood[i]/sum)<1e-12));
 }
 const delta=r=>r.weeks.at(-1).metrics.map(a=>(a.discounted-a.adaptive).toFixed(3));
 console.log(batch,delta(stable),delta(shift));
}
