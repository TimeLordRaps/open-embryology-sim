"use strict";
const assert=require("node:assert/strict");
const {forecastCohort,earlyScanMonitor}=require("../src/cohort");
const metric="Head Circumference";
const options={metric,count:2048,seed:42,assumed:5,actual:8,persistence:0.7,late:false};
const d=forecastCohort(options);
assert.deepEqual(d.frozenFit,d.matched.fit);
assert.deepEqual(d.matched.frozen,d.matched.fitted);
assert.equal(d.matched.frozenDifference,0);
assert.equal(d.matched.frozenStandardError,0);
const alt=forecastCohort({...options,priorSpread:8,priorCorrelation:.7});
assert.deepEqual(alt.frozenFit,d.experiment.fit);
assert.deepEqual(alt.experiment.frozen,d.experiment.fitted);
assert.deepEqual(alt.experiment.example.scans,d.experiment.example.scans);
assert.deepEqual(alt.experiment.fitted,d.experiment.fitted);
assert.deepEqual(d.frozenFit,forecastCohort({...options,late:true,actual:2,persistence:-.5,count:128}).frozenFit);
const late=forecastCohort({...options,late:true});
assert.deepEqual(late.experiment.monitor.noise,d.experiment.monitor.noise);
assert.equal(late.experiment.monitor.growth.status,"Unknown");
assert.equal(late.correlationOnly.monitor.growth.currentCount,0);
assert.deepEqual(late.correlationOnly.monitor,late.matched.monitor);
assert.deepEqual(late.experiment.example.score.estimate.frozen.inputs,[18,24]);
for(const key of ["matched","noiseOnly","correlationOnly","experiment"]){
 assert.equal(d[key].monitor.noise.status,["noiseOnly","experiment"].includes(key)?"Flagged":"No flag");
 assert.equal(d[key].monitor.growth.status,["correlationOnly","experiment"].includes(key)?"Flagged":"No flag");
}
// An unreleased observation throws on access, even if its status is stale.
function scans(n,delayed){
 return [18,24,28,32].map(week=>({week,status:"Available",
   release:week===28&&delayed?32*168:week*168+1,
   get observed(){
     if(week===32||week===28&&delayed)throw Error("Unreleased reading accessed");
     return week*10+(week===24?n:0);
   }}));
}
const train=[1,2,3,4].map(n=>scans(n,false));
const current=[6,7,8,9].map(n=>scans(n,true));
const check=earlyScanMonitor(metric,train,current);
assert.equal(check.growth.status,"Unknown");
const {interval}=require("../src/velocity");
const r=interval(metric,18,24);
const moment=n=>((60+n-6*r.mean)**2-(6*r.spread)**2)/2;
const moments=arr=>arr.map(moment);
const mean=a=>a.reduce((x,y)=>x+y)/a.length;
const v=a=>a.reduce((s,x)=>s+(x-mean(a))**2,0)/12;
const a=moments([1,2,3,4]),b=moments([6,7,8,9]);
assert.ok(Math.abs(check.noise.distance-(mean(b)-mean(a))/Math.sqrt(v(a)+v(b)))<1e-9);
for(const bad of [{priorSpread:11},{priorCorrelation:-1.1},{priorSpread:null},{priorCorrelation:NaN}])
 assert.throws(()=>forecastCohort({...options,...bad}),RangeError);
console.log("Historical fit isolation, release boundaries and independent variance comparison passed");
if(process.argv.includes("--repeat")){
 for(const count of [128,2048]){
   const totals={};
   for(let seed=100;seed<116;seed++){
     const run=forecastCohort({...options,count,trainingCount:count,seed});
     for(const key of ["matched","noiseOnly","correlationOnly","experiment"]){
       const row=totals[key]??={noise:0,growth:0,both:0};
       const n=run[key].monitor.noise.status==="Flagged",g=run[key].monitor.growth.status==="Flagged";
       row.noise+=Number(n);row.growth+=Number(g);row.both+=Number(n&&g);
     }
   }
   console.log(count,totals);
 }
}
