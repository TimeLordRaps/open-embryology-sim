"use strict";
const assert=require("node:assert/strict");
const {forecastCohort,networkOnly,reviewSites}=require("../src/cohort");
const {networkMaximum,calibrationSeeds,thresholdTrial,finishCalibration}=require("../src/thresholds");
const options={metric:"Head Circumference",count:2048,seed:103,actual:8,assumed:5,persistence:.7,late:false,changedSites:1};
const report=forecastCohort(options);
assert.deepEqual(networkOnly(options),report.network);
const calibrate=r=>calibrationSeeds(r.options.seed).map(s=>thresholdTrial(r.options,s));
const trials=calibrate(report);
const result=finishCalibration(report,trials);
assert.equal(result.threshold,3.14);
assert.equal(result.observed.assessed,34);
assert.equal(result.rank,190);
assert.equal(result.changes.noise.after,"Local only");
assert.equal(calibrationSeeds(10021).includes(10021),false);
assert.throws(()=>finishCalibration({...report,options:{...report.options,priorSpread:3}},trials),RangeError);
assert.throws(()=>finishCalibration(report,trials.slice(1)),RangeError);
assert.throws(()=>finishCalibration(report,trials.map(t=>({...t,assessed:17}))),RangeError);
assert.throws(()=>reviewSites(report.network.packets,NaN),RangeError);
const tied=finishCalibration(report,trials.map(t=>({...t,maximum:3.25})));
assert.equal(tied.threshold,3.26);
assert.equal(tied.adjustedCount,0);
assert.equal(finishCalibration(report,trials.map(t=>({...t,maximum:2}))).threshold,3);
const late=forecastCohort({...options,late:true});
const sparse=finishCalibration(late,calibrate(late));
assert.equal(sparse.observed.assessed,17);
assert.equal(sparse.changes.growth.after,"Incomplete");
assert.deepEqual(thresholdTrial(options,10000),thresholdTrial({...options,actual:0,persistence:-1,changedSites:0},10000));
console.log("Calibration rank, seed exclusion, missing signals, tie and cutoff checks passed");
if(process.argv.includes("--repeat")){
 for(const changedSites of [0,1,16]){
   const totals=[3,result.threshold].map(threshold=>({threshold,any:0,noiseAtFirst:0,growthAtFirst:0,pooledNoise:0,pooledGrowth:0}));
   for(let seed=20000;seed<20256;seed++){
     const network=networkOnly({...options,seed,changedSites});
     for(const t of totals){
       const r=reviewSites(network.packets,t.threshold);
       const any=Object.values(r.review).some(x=>x.flags.length)||[r.pooled.noise,r.pooled.growth].some(x=>x.status==="Flagged");
       assert.equal(any,networkMaximum(network).maximum>=t.threshold);
       t.any+=Number(any);
       t.noiseAtFirst+=Number(r.local[0].noise.status==="Flagged");
       t.growthAtFirst+=Number(r.local[0].growth.status==="Flagged");
       t.pooledNoise+=Number(r.pooled.noise.status==="Flagged");
       t.pooledGrowth+=Number(r.pooled.growth.status==="Flagged");
     }
   }
   console.log(changedSites,totals);
 }
}
