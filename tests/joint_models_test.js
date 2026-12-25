"use strict";
const assert=require("node:assert/strict");
const {jointModels,modelReplay}=require("../src/joint_models");
const {jointCohort}=require("../src/joint_cohort");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,seed:73,noiseSeed:39713,step:4,persistence:.5,
 spread:3,noise:3,headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8};
assert.throws(()=>jointModels({...base,now:30}),RangeError);
const study=jointModels(base);
const {scans,rows}=study.example;
for(let j=0;j<rows.length;j++){
 const prefix=scans.slice(0,j+2);
 assert.deepEqual(modelReplay(base,prefix),rows.slice(0,j+1));
 const changed=modelReplay(base,[...prefix.slice(0,-1),{week:prefix.at(-1).week,sizes:[333,207,63]}]).at(-1);
 for(const key of ["before","adaptive","fixed","predictions","equal"])assert.deepEqual(changed[key],rows[j][key]);
 if(j)assert.deepEqual(rows[j].before,rows[j-1].after);
 assert.ok(Math.abs(rows[j].after.reduce((a,b)=>a+b)-1)<1e-12);
 for(const m of study.weeks[j].metrics)assert.equal(m.closer+m.farther+m.tied,2000);
}
assert.deepEqual(rows[0].before,rows[1].before);
const cohort=jointCohort(base);
for(const [m,a] of study.weeks[1].metrics.entries()){
 assert.equal(a.fixed,cohort.horizons[0].metrics[m].updated.error);
 assert.equal(a.tied,2000);
}
assert.ok(study.weeks.at(-1).metrics.every(a=>a.adaptive<a.equal));
const neutral=jointModels({...base,actualPersistence:0});
assert.ok(neutral.weeks.at(-1).metrics.every(a=>a.adaptive>a.equal));
console.log("Prefix isolation, first follow-up parity, paired totals and reversal counterexample passed");
