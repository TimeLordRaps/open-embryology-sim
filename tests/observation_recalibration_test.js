"use strict";
const assert=require("node:assert/strict");
const {margin,compare,validateSeeds}=require("../src/observation_recalibration");
const {study,modes}=require("../src/observation_replay");
const {population,predictions,evaluate,score}=require("../src/observation_coverage");
const fixture=Array.from({length:9},(_,i)=>({target:i,mixture:{low:-1,high:1,mean:0}}));
assert.equal(margin(fixture),6);
assert.equal(margin(fixture.slice(0,4).map(x=>({...x,target:0}))),0);
assert.throws(()=>margin(fixture.slice(0,3)));
assert.throws(()=>margin([...fixture,{target:0,mixture:null}]));
assert.throws(()=>validateSeeds([5,8]));
assert.throws(()=>compare(fixture,-1));
assert.equal(compare(fixture,6).widened.covered,8);
const cases=study(),samples=population(cases);
for(const mode of modes){
 const {results}=predictions(cases,samples,mode,5,true);
 const expected=evaluate(cases,samples,mode,5).all.after;
 for(const method of ["mixture","fixed"])
   assert.deepEqual(score(results.map((r,i)=>[samples[i].target,r.after[method]])),expected[method]);
}
const report=require("../fixtures/observation_recalibration.json");
validateSeeds([...report.calibration,...report.evaluation]);
assert.equal(report.calibration.length,20);
assert.equal(report.evaluation.length,40);
for(const mode of modes){
 const q=report.queues[mode];
 assert.deepEqual(q.rounds.map(r=>r.seed),report.evaluation);
 for(const key of ["known","fixed","mixture","widened"]){
   assert.equal(q.all[key].n,8440);
   assert.equal(q.all[key].covered,q.both[key].covered+q.secondOnly[key].covered);
   assert.equal(q.all[key].covered,q.rounds.reduce((t,r)=>t+r[key].covered,0));
 }
 for(const x of [q.all,q.both,q.secondOnly,...q.rounds]){
   assert.ok(x.widened.covered>=x.mixture.covered);
   assert.ok(Math.abs(x.widened.width-x.mixture.width-2*q.extra)<1e-9);
   assert.equal(x.mixture.absoluteError,x.widened.absoluteError);
 }
 console.log(mode,q.extra,...["known","fixed","mixture","widened"].map(k=>[q.all[k].coverage,q.all[k].intervalScore]));
}
const historical=[];
for(const {seed} of require("../fixtures/observation_coverage_trials.json").rounds){
 const sample=population(cases,seed);
 // Known settings bypass the resampling result.
 const {results}=predictions(cases,sample,"same",1,true);
 historical.push(...results.map((r,i)=>[sample[i].target,r.after.known]));
}
assert.equal(score(historical).covered,3316);
