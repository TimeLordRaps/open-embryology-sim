"use strict";
const {runMixed}=require("./allocation_mixed_growth");
const {adaptive,thirdManifest}=require("./allocation_adaptive_width");
const {scoreReading}=require("./allocation_recovery_scores");
const {priorVariance}=require("./allocation_interval_calibration");
const {decisions}=require("./allocation_reliability_shift");
const earlier=[require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source];
const sixth=()=>thirdManifest("retention-v1",earlier.flat());

function choices(pairs,every,outage,book=null){
 const history=[];
 return decisions(pairs,every,outage,book).map((a,i)=>{
   const rising=history.length>=4&&priorVariance(history.slice(-2))>priorVariance(history.slice(-4,-2));
   const reset=history.length>=2&&priorVariance(history.slice(-2))<=2;
   if(a.available)history.push(pairs[i]);
   return {reset,completed:a.available,method:a.recent,window:rising?"spread":"week"};
 });
}
function run(count=12,source=sixth(),compare=false,audit=null){
 const rows=[],first=new Map();
 runMixed(count,false,({cohort,pattern,factor,j,reports,readings,truth})=>{
   if(factor===1){first.set(j,{cohort,pattern,reports,readings});return;}
   const low=first.get(j);
   if(low.cohort!==cohort||low.pattern!==pattern)throw Error("Unpaired inputs");
   for(const direction of ["rise","fall"]){
     const join=(a,b)=>direction==="rise"?a.slice(0,60).concat(b.slice(60)):b.slice(0,60).concat(a.slice(60));
     const predictions=adaptive(join(low.reports,reports),"controls");
     for(const every of [5,10])for(const outage of [false,true]){
       const policy=choices(join(low.readings,readings),every,outage);
       let completed=0;
       for(const start of [60,80,100]){
         const row={cohort,pattern,direction,j,every,outage,start,spaced:0};
         for(const k of ["base","week","spread","trend"])row[k]={covered:0,interval:0,width:0};
         if(compare)row.reset={covered:0,interval:0,width:0,reverted:0};
         for(let i=start;i<start+20;i++){
           const {method,window}=policy[i],p=predictions[i];
           if(p.week.n!==p.spread.n)throw Error("Unequal report counts");
           if(compare){
             const revert=policy[i].reset;
             row.reset.reverted+=+revert;
             if(audit){
               const original=scoreReading(p.base,truth[i][j]);
               const chosen=scoreReading(revert?p.base:p[window][method],truth[i][j]);
               audit({cohort,pattern,direction,j,every,outage,i,completed,revert,original,chosen});
               completed+=+policy[i].completed;
             }
             const s=scoreReading(revert?p.base:p[window][method],truth[i][j]);
             for(const f of ["covered","width","interval"])row.reset[f]+=s[f];
           }
           row.spaced+=+(window==="spread");
           for(const k of ["base","week","spread","trend"]){
             const forecast=k==="base"?p.base:p[k==="trend"?window:k][method];
             const s=scoreReading(forecast,truth[i][j]);
             for(const field of Object.keys(row[k]))row[k][field]+=s[field];
           }
         }
         rows.push(row);
       }
     }
   }
 },source);
 return {source,rows};
}
module.exports={choices,run,sixth};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_retention_trend.json"),JSON.stringify(run()));
