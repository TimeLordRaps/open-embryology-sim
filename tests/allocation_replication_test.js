"use strict";
const assert=require("node:assert/strict");
const data=require("../fixtures/allocation_replication.json");
const {setup}=require("../src/cohort_calibration");
const {profileReport}=require("../src/allocation_staffing");
const {baselineSamples}=require("../src/allocation_ensemble");
const {adjustScan,adaptiveScan}=require("../src/allocation_holdout");
const {report}=setup();
for(const block of data.blocks){
 const c=data.cases.find(r=>r.block===block);
 const study=profileReport(report,c.profile).schedules[0].results[c.slot].study;
 const sample=second=>baselineSamples({...study.inputs,seed:c.seed},study.weeks,[c.readings[0],second],1024);
 const {truth,checkSeed}=sample(c.readings[1]);
 assert.equal(checkSeed,c.checkSeed);
 const scans=[study.inputs.anchor,{week:study.weeks[0],sizes:c.readings[0]},{week:study.weeks[1],sizes:[null,null,null]}];
 const prior=require("../src/joint_update").jointUpdate({...study.inputs,now:study.weeks[1],partial:true,scans});
 const predicted=prior.scannerScores.visits[1].readings.map(r=>r.scanner.mean);
 for(const {offset,buffered} of c.scans){
   const observed=c.readings[1].map((x,i)=>x+offset[i]);
   const fits=[observed,adjustScan(predicted,observed).adjusted,adaptiveScan(predicted,observed).adjusted].map(sample);
   const ok=Array(1024).fill(true);
   truth.forEach((visit,t)=>visit.forEach((values,j)=>{
     const intervals=fits.map(f=>f.visits[t].metrics[j]);
     const lo=Math.min(...intervals.map(m=>m.low)),hi=Math.max(...intervals.map(m=>m.high));
     const mid=(hi+lo)/2,half=(hi-lo)/2;
     values.forEach((x,d)=>{if(x<mid-half*buffered.lower||x>mid+half*buffered.upper)ok[d]=false;});
   }));
   assert.equal(ok.filter(Boolean).length,buffered.hits);
 }
}
console.log("39 vector-shift path counts matched direct interval replay");
