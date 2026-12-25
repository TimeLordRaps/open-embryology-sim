"use strict";
const assert=require("node:assert/strict");
const {ensemble,factor}=require("../src/allocation_ensemble");
const {setup}=require("../src/cohort_calibration");
const {report}=setup();
const study=report.schedules[0].results[0].study;
const revision=study.example.revisions.at(-1);
const args=[study.inputs,study.weeks,revision];
const paths=ensemble(...args,32768);
assert.deepEqual(paths,ensemble(...args,32768));
assert.deepEqual(paths.examples,ensemble(...args).examples);
assert.equal(paths.examples.length,12);
assert.ok(paths.visits.length>=3);
let maxError=0;
for(const [i,v] of paths.visits.entries()){
 assert.equal(v.week,study.weeks[2]+i*study.inputs.step);
 for(const m of v.metrics){
   const sd=(m.high-m.low)/(2*1.2815515655446004);
   for(const [estimate,target] of [[m.sampleMean,m.mean],[m.median,m.mean],[m.p10,m.low],[m.p90,m.high]]){
     const error=Math.abs(estimate-target)/sd;
     maxError=Math.max(maxError,error);
     assert.ok(error<.05,JSON.stringify({estimate,target,sd,error}));
   }
 }
}
assert.deepEqual(factor([[1,1],[1,1]]),[[1,0],[1,0]]);
assert.throws(()=>factor([[1,2],[2,1]]));
assert.throws(()=>ensemble(...args,0));
console.log(paths.visits.map(v=>v.week),maxError,"maximum deviation in model standard deviations");
