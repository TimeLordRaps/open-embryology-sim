"use strict";
const assert=require("node:assert/strict");
const {study}=require("../src/observation_replay");
const {run,propagate}=require("../src/observation_uncertainty");
const {replicateGaps}=require("../src/observation_repeats");
const cases=study(),gaps=replicateGaps(cases,0,3,.5);
const result=run(cases,gaps,16,"same",120,0);
assert.equal(result.pairs,22);
assert.equal(result.audit.unsupported,0);
assert.equal(result.audit.below,10);
const ignored=gaps.map((x,i)=>i===16||!cases[i].offers.same?.accepted?[NaN,NaN]:x);
assert.deepEqual(run(cases,ignored,16,"same",120,0),result);
assert.equal(run(cases,gaps,16,"same",97,0,0,14).mixture,null);
assert.equal(run(cases,gaps,16,"same",120,0,0,null).withoutSecond,null);
assert.deepEqual(run(cases,gaps,16,"same",97,0).readings.map(x=>x.week),[30]);
assert.deepEqual(run(cases,gaps,16,"same",98,0).readings.map(x=>x.week),[24,30]);
const constant={mean:10,low:8,high:12};
assert.deepEqual(propagate(gaps,()=>constant).mixture,constant);
assert.equal(propagate([[1,1],[3,3]],()=>constant).mixture,null);
assert.equal(propagate([],()=>constant).fixed,null);
assert.throws(()=>propagate(gaps,()=>constant,-1));
for(const x of [result,result.withoutSecond]){
 assert.ok(x.mixture.low<x.mixture.mean&&x.mixture.mean<x.mixture.high);
 assert.notEqual(x.fixed.low,x.mixture.low);
}
assert.ok(result.mixture.high-result.mixture.low<result.withoutSecond.mixture.high-result.withoutSecond.mixture.low);
console.log("Repeatability propagation checks passed",result.withoutSecond.mixture);
