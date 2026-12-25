"use strict";
const assert=require("node:assert/strict");
const {flowForecast,flowReplay}=require("../src/gestation_forecast");
const reference=new Map([[20,130.5],[24,127.1],[28,110.3],[32,102.3]]);
const cohort=new Map([[20,89.4],[24,116.7],[28,110.2],[32,94.1]]);
const before=flowReplay(reference,cohort);
for(const t of before.trials){
 const altered=new Map(cohort);
 for(const week of altered.keys())if(week>t.from)altered.set(week,900);
 const after=flowReplay(reference,altered).trials.find(v=>v.from===t.from&&v.to===t.to);
 assert.deepEqual(after.prediction,t.prediction);
 assert.notDeepEqual(after.errors,t.errors);
 assert.ok(Object.isFrozen(t.prediction));
}
assert.equal(before.trials.length,6);
for(const value of [NaN,Infinity,0,-1,undefined])assert.equal(flowForecast(reference,{week:20,value},24),null);
for(const week of [19,20,25,35])assert.equal(flowForecast(reference,{week:20,value:100},week),null);
assert.equal(flowForecast(reference,{week:20,value:5},32),null);
const missing=new Map(cohort);missing.delete(24);
const replay=flowReplay(reference,missing);
assert.deepEqual(replay.horizons.map(h=>h.count),[1,1,1]);
assert.equal(replay.horizons[0].mean,null);
assert.equal(replay.horizons[1].mean,null);
assert.deepEqual(replay.horizons[2],before.horizons[2]);
assert.deepEqual(replay.trials[0].prediction,before.trials[0].prediction);
console.log("PASS future perturbations, missing weeks, invalid inputs and unsupported extrapolation");
