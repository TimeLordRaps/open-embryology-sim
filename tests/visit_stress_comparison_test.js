"use strict";
const assert=require("node:assert/strict");
const {compare}=require("../src/visit_stress_comparison");
const {totals,tasks,paired,policies}=compare();
assert.equal(new Set(tasks.map(t=>[t.batch.seed,t.issued,t.week,t.metric].join("/"))).size,300);
for(const {name,visitPenalty,stressExtra} of policies){
 const rows=tasks.map(t=>t[name]);
 for(const p of rows){
   assert.ok(p.cost<=6);
   assert.equal(p.stressMultiplier,visitPenalty+stressExtra);
   assert.equal(p.testMinimum,Math.min(...Object.values(p.gains)));
 }
 const negatives=rows.filter(p=>p.testMinimum < -1e-10);
 assert.equal(negatives.length,totals[name].negative);
 assert.ok(Math.abs(negatives.reduce((sum,p)=>sum-p.testMinimum,0)/300-totals[name].meanLoss)<1e-10);
}
assert.deepEqual(policies.map(p=>totals[p.name].negative),[33,23,23]);
assert.deepEqual(paired.uniform,{different:14,improved:11,worsened:3});
assert.ok(totals.uniform.meanLoss<totals.targeted.meanLoss);
assert.ok(totals.uniform.minimumGain<totals.targeted.minimumGain);
console.log("Paired comparison replay passed");
