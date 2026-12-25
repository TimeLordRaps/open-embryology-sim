"use strict";
const {score,population,predictions}=require("./observation_coverage");
const {study,modes}=require("./observation_replay");

// Rank the signed distance outside the two bounds. Only widen intervals.
function margin(rows){
 const distances=rows.map(({target,mixture:v})=>{
   if(!v||![target,v.low,v.high].every(Number.isFinite)||v.low>v.high)
     throw RangeError("Incomplete calibration sample");
   return Math.max(v.low-target,target-v.high);
 }).sort((a,b)=>a-b);
 const rank=Math.ceil(4*(rows.length+1)/5);
 if(rank>rows.length)throw RangeError("Insufficient calibration cases");
 return Math.max(0,distances[rank-1]);
}
function compare(rows,extra){
 if(!Number.isFinite(extra)||extra<0)throw RangeError("Invalid margin");
 const summary={};
 for(const key of ["known","fixed","mixture","widened"]){
   summary[key]=score(rows.map(row=>{
     const v=row.mixture;
     return [row.target,key==="widened"&&v?{...v,low:v.low-extra,high:v.high+extra}:row[key]??null];
   }));
 }
 return summary;
}
function validateSeeds(seeds){
 const streams=new Set();
 for(const seed of seeds){
   if(!Number.isInteger(seed)||seed<0||seed>4294967292)throw RangeError("Invalid seed");
   for(let s=seed;s<seed+4;s++){
     if(streams.has(s))throw RangeError("Overlapping seeds");
     streams.add(s);
   }
 }
}
function experiment(){
 const cases=study(),draws=50;
 const calibration=Array.from({length:20},(_,i)=>130007+101*i);
 const evaluation=Array.from({length:40},(_,i)=>240007+101*i);
 validateSeeds([...calibration,...evaluation]);
 function generate(seed){
   const samples=population(cases,seed);
   return Object.fromEntries(modes.map(mode=>{
     const {first,results}=predictions(cases,samples,mode,draws,true);
     return [mode,results.map(({after},i)=>({target:samples[i].target,both:first[i],...after}))];
   }));
 }
 const training=calibration.map(generate);
 const margins=Object.fromEntries(modes.map(mode=>[mode,margin(training.flatMap(t=>t[mode]))]));
 const test=evaluation.map(generate);
 const queues={};
 for(const mode of modes){
   const rows=test.flatMap(t=>t[mode]),extra=margins[mode];
   queues[mode]={extra,all:compare(rows,extra),both:compare(rows.filter(r=>r.both),extra),
    secondOnly:compare(rows.filter(r=>!r.both),extra),
    rounds:test.map((t,i)=>({seed:evaluation[i],...compare(t[mode],extra)}))};
 }
 return {calibration,evaluation,draws,queues};
}
module.exports={margin,compare,validateSeeds,experiment};
if(require.main===module)console.log(JSON.stringify(experiment(),null,2));
