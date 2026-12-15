"use strict";
const {study,forecastInputs,modes}=require("./observation_replay");
const {propagate}=require("./observation_uncertainty");
const {individualGrowth,syntheticReadings}=require("./individual_growth");
const {jointCohortData}=require("./joint_cohort");
const weeks=[24,30,36];
function population(cases,seed=73103){
 const inputs=cases.map(c=>forecastInputs(c,false,null,false,null,{noise:3,biasShare:0}).settings);
 const base=inputs[0].anchor.sizes;
 const {model,reading}=jointCohortData({...inputs[0],now:18,seed,actualNoise:3,actualPersistence:.5,noiseSeed:seed+1});
 // Growth increments are additive. Shift each trajectory to its own anchor.
 const paths=inputs.map(({anchor},i)=>model.paths[i].map(row=>row.map((x,m)=>x+anchor.sizes[m]-base[m])));
 function reader(noiseSeed){
   const samples=paths.map(truth=>({truth,visits:truth.slice(0,2).map(row=>({sizes:row.map(reading)}))}));
   return syntheticReadings(samples,weeks,[24,30].map(week=>({week,metric:0})),{actualNoise:3,noiseSeed},.5);
 }
 const a=reader(seed+2),b=reader(seed+3);
 return paths.map((path,i)=>({settings:inputs[i],target:path[2][0],values:a[i].values,
   gaps:a[i].values.map((x,j)=>x-b[i].values[j])}));
}
function score(pairs){
 let covered=0,width=0,absoluteError=0,penalty=0,missing=0;
 for(const [target,v] of pairs){
   if(!Number.isFinite(target))throw RangeError("Invalid target");
   if(v===null){missing++;continue;}
   const {low,high,mean}=v;
   if(![low,high,mean].every(Number.isFinite)||low>high)throw RangeError("Invalid interval");
   const miss=Math.max(0,low-target,target-high);
   covered+=Number(miss===0);
   width+=high-low;
   absoluteError+=Math.abs(target-mean);
   penalty+=high-low+10*miss;
 }
 const n=pairs.length-missing;
 return {n,missing,covered,coverage:n?covered/n:null,width:n?width/n:null,absoluteError:n?absoluteError/n:null,intervalScore:n?penalty/n:null};
}
function predictions(cases,samples,mode,draws=500,diagnostic=false){
 if(!modes.includes(mode)||cases.length!==samples.length)throw RangeError("Invalid cohort");
 const first=cases.map(c=>!!c.offers[mode]?.accepted&&c.offers[mode].day<=120);
 const eligible=first.flatMap((yes,i)=>yes?[i]:[]);
 const results=samples.map(({settings,values},i)=>{
   const rows=eligible.filter(j=>i!==j).map(j=>samples[j].gaps);
   function predict(second){
     const obs=[];
     if(first[i])obs.push({week:24,metric:0,value:values[0]});
     if(second)obs.push({week:30,metric:0,value:values[1]});
     const fit=q=>individualGrowth({...settings,...q},weeks,obs,false).updated.at(-1).sizes[0];
     if(!obs.length){
       const prior=fit({noise:3,biasShare:0});
       return {fixed:prior,mixture:prior};
     }
     const result=propagate(rows,fit,draws);
     if(diagnostic)result.known=fit({noise:3,biasShare:.5});
     return result;
   }
   if(diagnostic)return {after:predict(true)};
   return {before:predict(false),after:predict(true)};
 });
 return {first,results};
}
function evaluate(cases,samples,mode,draws=500){
 const {first,results}=predictions(cases,samples,mode,draws);
 const groups={};
 for(const group of ["all","both","secondOnly"]){
   const ids=first.flatMap((yes,i)=>group==="all"||yes===(group==="both")?[i]:[]);
   const out=groups[group]={};
   for(const stage of ["before","after"]){
     out[stage]={};
     for(const method of ["fixed","mixture"])
       out[stage][method]=score(ids.map(i=>[samples[i].target,results[i][stage][method]]));
     out[stage].audit=Object.fromEntries(["draws","below","above","unsupported"].map(key=>
       [key,ids.reduce((sum,i)=>sum+(results[i][stage].audit?.[key]??0),0)]));
   }
 }
 return groups;
}
module.exports={score,population,evaluate,predictions};
if(require.main===module){
 const cases=study(),seed=73103,samples=population(cases,seed);
 console.log(JSON.stringify({seed,draws:500,day:120,metric:"Head circumference in millimetres",week:36,
   queues:Object.fromEntries(modes.map(mode=>[mode,evaluate(cases,samples,mode)]))},null,2));
}
