"use strict";
const assert=require("node:assert/strict");
const {choose,checkSeeds,evaluate}=require("../src/visit_penalty_evaluation");
const {block,study}=require("../src/visit_penalty_study");
const row=(multiplier,negative,minimumGain)=>({multiplier,negative,minimumGain,targets:20});
assert.equal(choose([row(1,1,2),row(0,2,3)],.05),1);
assert.equal(choose([row(1,1,2),row(2,0,2)],.05),2);
assert.equal(choose([row(1,1,2),row(0,1,2)],.05),0);
assert.throws(()=>choose([row(1,2,1)],.05),RangeError);
assert.throws(()=>choose([],NaN),RangeError);
assert.throws(()=>checkSeeds([...block(0),...block(0)]),RangeError);
assert.throws(()=>checkSeeds([{seed:1,noiseSeed:1}]),RangeError);
const report=evaluate();
assert.equal(report.candidates.length,17);
assert.equal(report.multiplier,.5);
assert.equal(report.batches.length,10);
checkSeeds(report.calibration.concat(report.batches.map(b=>b.batch)));
assert.deepEqual(report.totals.map(t=>[t.targets,t.negative,t.batchesWithinLimit,t.noReadings]),
 [[300,46,0,138],[300,35,0,175]]);
const pooled=study([...block(71),...block(72)],[0,.5]);
for(const [i,r] of pooled.entries()){
 const actual=report.totals[i];
 for(const k of ["negative","noReadings","targets","improved","worsened"])assert.equal(actual[k],r[k]);
 for(const k of ["minimumGain","originalGain"])assert.ok(Math.abs(actual[k]-r[k])<1e-12);
}
assert.ok(Math.abs(report.retained-pooled[1].minimumGain/pooled[0].minimumGain)<1e-12);
// Replace every fresh result and verify that selection still sees only calibration.
let calls=0;
const changed=evaluate(.05,(batches,penalties)=>{
 if(calls++===0){
   assert.deepEqual(batches,block(0));
   return report.candidates;
 }
 assert.equal(batches.length,1);
 assert.deepEqual(penalties,[0,.5]);
 return report.totals.map(t=>({...t,negative:0,minimumGain:0}));
});
assert.equal(calls,11);
assert.equal(changed.multiplier,report.multiplier);
assert.equal(changed.retained,null);
console.log(report.candidates.find(r=>r.multiplier===report.multiplier));
console.log("Selection isolation and pooled replay passed");
