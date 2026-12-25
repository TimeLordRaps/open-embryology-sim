"use strict";
const assert=require("node:assert/strict");
const {jointModels,modelReplay}=require("../src/joint_models");
const {jointBatch,jointCohortData}=require("../src/joint_cohort");
const {interval}=require("../src/velocity");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,spread:3,noise:3,
 headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8,...jointBatch(73,1)};
const transition={after:26,persistence:.8};

const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+" vs "+y);
for(let batch=1;batch<=5;batch++){
 const inputs={...base,...jointBatch(73,batch)};
 const steady=jointModels(inputs),shift=jointModels({...inputs,transition});
 for(const [name,result] of [["steady",steady],["shift",shift]]){
   const {scans,rows}=result.example;
   const manual=[0,.5,1].map(retention=>modelReplay({...inputs,retention},scans));
   const cumulative=[1,1,1];
   for(const [j,r] of rows.entries()){
     assert.deepEqual(r.ruleForecasts,manual.map(trace=>trace[j].discounted));
     const changed=modelReplay(inputs,[...scans.slice(0,j+1),{week:r.week,sizes:[344,319,69]}]).at(-1);
     assert.deepEqual(r.automatic,changed.automatic);
     assert.deepEqual(r.ruleBefore,changed.ruleBefore);
     const mass=cumulative.reduce((s,x)=>s+x);
     manual.forEach((trace,i)=>{
       close(r.ruleBefore[i],cumulative[i]/mass);
       const likelihood=trace[j].recentBefore.reduce((s,w,k)=>s+w*Math.exp(r.evidence[k]),0);
       close(Math.log(likelihood),r.predictive[i]);
       cumulative[i]*=likelihood;
     });
     if(j<4)assert.deepEqual(r.automatic,r.uniformRules);
     for(const m of result.weeks[j].metrics){
       close(m.automatic-m.uniformRules,m.pairedChange);
       assert.ok(Number.isFinite(m.pairedStandardError));
       if(j<4)assert.equal(m.pairedStandardError,0);
     }
   }
   assert.ok(result.weeks.at(-1).metrics.every(m=>m.pairedStandardError>0));
   console.log(batch,name,result.weeks.at(-1).metrics.map(m=>m.pairedChange.toFixed(5)).join(" "));
 }
}
