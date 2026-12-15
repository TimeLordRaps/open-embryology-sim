"use strict";
const assert=require("node:assert/strict");
const {study}=require("../src/observation_replay");
const {population,score,evaluate}=require("../src/observation_coverage");
const v={low:1,mean:2,high:3};
assert.deepEqual(score([[1,v],[3,v],[5,v],[0,null]]),
 {n:3,missing:1,covered:2,coverage:2/3,width:2,absoluteError:5/3,intervalScore:26/3});
assert.equal(score([[1,null]]).coverage,null);
assert.throws(()=>score([[NaN,v]]));
const cases=study(),samples=population(cases);
assert.deepEqual(samples,population(cases));
const run=data=>evaluate(cases,data,"same",5);
const base=run(samples);
assert.equal(base.both.after.mixture.n,23);
assert.equal(base.secondOnly.after.mixture.n,188);
assert.deepEqual(run(samples.map((s,i)=>cases[i].offers.same?.accepted?s:
 {...s,gaps:[NaN,NaN],values:[NaN,s.values[1]]})),base);
const changed=run(samples.map(s=>({...s,values:[s.values[0],s.values[1]+20]})));
assert.deepEqual(changed.all.before,base.all.before);
assert.notDeepEqual(changed.all.after,base.all.after);
const shifted=run(samples.map(s=>({...s,target:s.target+1000})));
assert.equal(shifted.all.after.mixture.width,base.all.after.mixture.width);
assert.equal(shifted.all.after.mixture.covered,0);
const report=require("../fixtures/observation_coverage.json");
const trials=require("../fixtures/observation_coverage_trials.json").rounds;
assert.equal(new Set(trials.map(t=>t.seed)).size,20);
for(const {queues} of [report,...trials])for(const q of Object.values(queues)){
 for(const stage of ["before","after"])for(const method of ["fixed","mixture"]){
   const all=q.all[stage][method];
   assert.equal(all.n,211);
   assert.equal(all.missing,0);
   for(const key of ["covered","n"])assert.equal(all[key],q.both[stage][method][key]+q.secondOnly[stage][method][key]);
 }
}
console.log("Coverage, withheld readings, target isolation and group totals passed");
