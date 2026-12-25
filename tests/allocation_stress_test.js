"use strict";
const assert=require("node:assert/strict");
const {ensemble,checkBands}=require("../src/allocation_ensemble");
const {interval}=require("../src/velocity");
const {setup}=require("../src/cohort_calibration");
const {report}=setup();
const byScenario=new Map();
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),16384);
 const {stresses,coverage}=f.bands;
 assert.equal(stresses.length,6);
 assert.deepEqual(stresses[0].coverage,coverage);
 for(const s of stresses){
   const c=s.coverage;
   for(const key of ["perVisit","pathBand","jointBand"]){
     assert.equal(c.firstExit[key].reduce((a,b)=>a+b,0)+c[key].all,c.count);
   }
   if(!byScenario.has(s.id))byScenario.set(s.id,[]);
   byScenario.get(s.id).push(c.jointBand.all/c.count);
 }
 const [base,,,variable,slow,fast]=stresses;
 assert.ok(variable.coverage.jointBand.all<base.coverage.jointBand.all);
 const shifts=[0,0,0];
 f.visits.forEach((v,k)=>v.metrics.forEach(({metric},j)=>{
   const step=study.inputs.step;
   shifts[j]+=.5*step*interval(metric,v.week-step,v.week).spread;
   for(let i=0;i<12;i++){
     const x=base.paths[i][k][j];
     assert.ok(Math.abs(slow.paths[i][k][j]-x+shifts[j])<1e-9);
     assert.ok(Math.abs(fast.paths[i][k][j]-x-shifts[j])<1e-9);
   }
 }));
}
for(const [id,rates] of byScenario)console.log(id,Math.min(...rates),Math.max(...rates));
const bounds=Array.from({length:3},()=>({metrics:Array.from({length:3},()=>({p10:-1,p90:1,pathBand:[-1,1],jointBand:[-1,1]}))}));
const values=bounds.map(()=>Array.from({length:3},()=>[0,0,0,0]));
values[2][0][0]=2;values[0][2][0]=2;values[1][2][1]=2;values[1][1][1]=2;values[1][0][2]=2;
assert.deepEqual(checkBands(bounds,values).firstExit.jointBand,[1,2,0]);
