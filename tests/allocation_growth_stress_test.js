"use strict";
const assert=require("node:assert/strict");
const {target,worlds}=require("../src/allocation_growth_stress");
const {jointGrowth}=require("../src/joint_growth");
const {measurements}=require("../src/growth");
const {manifest,results}=require("../fixtures/allocation_cohort_replay.json");
const report=require("../src/cohort_calibration").setup().report;
const profiles=Object.fromEntries(["earlier","later"].map(k=>[k,require("../src/allocation_staffing").profileReport(report,k)]));
let checked=0;
for(const m of manifest.filter(m=>m.block%3===1&&m.i===m.batch)){
 const {inputs}=profiles[m.batch%2?"earlier":"later"].schedules[0].results[m.i].study;
 const opts={...inputs,now:inputs.anchor.week,seed:m.seed};
 const base=jointGrowth(opts);
 const c={history:base.paths[0].slice(0,3),outcome:base.paths[0][3],weeks:base.linked.slice(0,4).map(v=>v.week),
   persistence:inputs.persistence,fits:[{metrics:measurements.map(metric=>({metric}))}]};
 for(const [world,p,scale] of worlds){
   const changed=jointGrowth({...opts,transition:{after:c.weeks[2],persistence:p}});
   assert.deepEqual(changed.paths[0].slice(0,3),c.history);
   const y=target(c,p,scale);
   for(let j=0;j<3;j++){
     const {mean}=require("../src/velocity").interval(measurements[j],c.weeks[2],c.weeks[3]);
     const center=c.history[2][j]+mean*(c.weeks[3]-c.weeks[2]);
     assert.ok(Math.abs(y[j]-(center+scale*(changed.paths[0][3][j]-center)))<1e-9);
   }
   checked++;
 }
}
const rows=require("../fixtures/allocation_growth_stress.json");
assert.equal(rows.length,120);
for(const r of rows){
 assert.equal(r.n,155520);
 assert.ok(r.raw.n===360&&r.scores.every(x=>Number.isFinite(x)&&x>0));
 if(r.world==="reference"){
   const t=results.find(t=>t.cohort===r.cohort&&t.factor===r.factor&&t.scope==="original").trials[0];
   assert.deepEqual(t.covered,r.covered);
   assert.ok(r.scores.every((s,i)=>Math.abs(s-t.scores[i])<1e-6));
 }
}
console.log(checked,"paired growth transitions matched direct replay and 24 baseline groups reproduced");
