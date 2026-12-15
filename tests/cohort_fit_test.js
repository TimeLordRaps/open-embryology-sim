"use strict";
const assert=require("node:assert/strict");
const {forecastCohort,fitScanDifferences}=require("../src/cohort");
const {interval}=require("../src/velocity");
const {measurements}=require("../src/growth");
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+" vs "+y);
// Enumerating all seven independent signs gives exact second moments.
// These are bounded, non-Gaussian training fixtures.
for(const metric of measurements)for(const rho of [-0.65,0,0.8]){
 const weeks=[18,24,28,32];
 const records=Array.from({length:128},(_,i)=>{
   const sign=k=>i&(1<<k)?1:-1;
   let size=100,rate=sign(0);
   return weeks.map((w,k)=>{
     if(k){
       if(k>1)rate=rho*rate+Math.sqrt(1-rho*rho)*sign(k-1);
       const r=interval(metric,weeks[k-1],w);
       size+=(w-weeks[k-1])*(r.mean+rate*r.spread);
     }
     return size+3.25*sign(k+3);
   });
 });
 const fit=fitScanDifferences(metric,records);
 near(fit.spread,3.25);near(fit.rho,rho);
 assert.equal(fit.limited,false);
}
const opts={metric:measurements[0],count:128,seed:42,assumed:5,actual:8,persistence:0.7,late:false,trainingCount:128};
const run=changes=>forecastCohort({...opts,...changes}).experiment;
const baseline=run({});
const more=run({trainingCount:512});
assert.deepEqual(more.example.scans,baseline.example.scans);
assert.deepEqual(more.persistent,baseline.persistent);
assert.notDeepEqual(more.fit,baseline.fit);
assert.deepEqual(run({count:8192,late:true,assumed:1,forecastCorrelation:-0.8}).fit,baseline.fit);
assert.deepEqual(run({forecastCorrelation:0,assumed:0}).fitted,baseline.fitted);
// Recreate the reserved training block by using its start as a fresh
// evaluation seed, and rebuild paired losses from inspected cases.
const shifted=(opts.seed+Math.imul(8192*16,0x6d2b79f5))>>>0;
const records=[],loss=[];
for(let i=1;i<=128;i++){
 const train=forecastCohort({...opts,seed:shifted},i).experiment.example;
 records.push(train.scans.map(s=>s.observed));
 const {scans,score}=forecastCohort(opts,i).experiment.example;
 const err=k=>Math.abs(scans[3].observed-score.estimate[k].mean);
 loss.push(err("fitted")-err("persistent"));
}
assert.deepEqual(fitScanDifferences(opts.metric,records),baseline.fit);
const mean=loss.reduce((x,y)=>x+y)/loss.length;
near(mean,baseline.fittedDifference);
near(Math.sqrt(loss.reduce((s,x)=>s+(x-mean)**2,0)/(127*128)),baseline.fittedStandardError);
const edge=run({actual:10});
assert.equal(edge.fit.limited,true);
assert.equal(edge.fit.spread,10);assert.equal(edge.fit.rho,.999);
assert.ok(edge.fit.correlation.raw>1);
for(const trainingCount of [0,127,128.2,8193,null])assert.throws(()=>run({trainingCount}),RangeError);
assert.throws(()=>fitScanDifferences(opts.metric,[[1,2,3,4],[1,2,null,4]]),RangeError);
console.log("Exact moment recovery, reserved training draws, fitted loss reconstruction and bounds passed");
if(process.argv.includes("--repeat")){
 for(const trainingCount of [128,2048]){
   const runs=Array.from({length:16},(_,i)=>forecastCohort({...opts,count:2048,trainingCount,seed:100+i}).experiment);
   const average=f=>runs.reduce((n,r)=>n+f(r),0)/runs.length;
   console.log({trainingCount,limited:runs.filter(r=>r.fit.limited).length,
     lowerError:runs.filter(r=>r.fittedDifference<0).length,
     meanDifference:average(r=>r.fittedDifference),coverage:average(r=>r.fitted.coverage),
     correlationError:average(r=>Math.abs(r.fit.rho-opts.persistence))});
 }
}
