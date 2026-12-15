"use strict";
const thresholdTools=typeof module==="undefined"?{networkOnly,reviewSites}:require("./cohort");

// The unit of calibration is a whole unchanged network. Count all local
// and pooled checks together. Leave-one-out displays are descriptive only.
function networkMaximum(network){
 const checks=[...network.local,network.pooled].flatMap(s=>[s.noise,s.growth]);
 const valid=checks.filter(s=>Number.isFinite(s.distance));
 if(!valid.length)throw RangeError("No assessable signals.");
 return {maximum:Math.max(...valid.map(s=>Math.abs(s.distance))),assessed:valid.length};
}
function calibrationSeeds(seed){
 return Array.from({length:200},(_,i)=>10000+i).filter(s=>s!==seed).slice(0,199);
}
function calibrationDesign(options){
 const {metric,count,trainingCount=2048,priorSpread=5,priorCorrelation=0,siteCount=16,late}=options;
 return [metric,count,trainingCount,priorSpread,priorCorrelation,siteCount,late];
}
function thresholdTrial(options,seed){
 const network=thresholdTools.networkOnly({...options,seed,changedSites:0});
 return {seed,design:calibrationDesign(options),...networkMaximum(network)};
}
function finishCalibration(report,trials){
 const {options,network}=report;
 const seeds=calibrationSeeds(options.seed);
 const observed=networkMaximum(network);
 if(trials.length!==seeds.length||!seeds.every((seed,i)=>trials[i]?.seed===seed&&
    JSON.stringify(trials[i].design)===JSON.stringify(calibrationDesign(options))&&
    trials[i].assessed===observed.assessed&&Number.isFinite(trials[i].maximum)&&trials[i].maximum>=0))
   throw RangeError("Expected separate calibration runs with matching signal availability.");
 // Round upward to the next hundredth to keep ties at the selected rank below the cutoff.
 const rank=Math.ceil(0.95*(trials.length+1));
 const ordered=trials.map(t=>t.maximum).sort((a,b)=>a-b);
 const threshold=Math.max(3,(Math.floor(ordered[rank-1]*100)+1)/100);
 const alternate=thresholdTools.reviewSites(network.packets,threshold);
 const changes={};
 for(const key of ["noise","growth"]){
   const ids=new Set(alternate.review[key].flags.map(f=>f.site));
   changes[key]={removed:network.review[key].flags.filter(f=>!ids.has(f.site)).map(f=>f.site),
     before:network.review[key].status,after:alternate.review[key].status,
     pooledBefore:network.pooled[key].status,pooledAfter:alternate.pooled[key].status};
 }
 return {version:report.version,options,trials,rank,threshold,observed,changes,
   originalCount:ordered.filter(x=>x>=3).length,adjustedCount:ordered.filter(x=>x>=threshold).length};
}
if(typeof module!=="undefined")module.exports={networkMaximum,calibrationSeeds,thresholdTrial,finishCalibration};
