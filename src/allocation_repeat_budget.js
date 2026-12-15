"use strict";
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {runMixed}=require("./allocation_mixed_growth");
const {choices}=require("./allocation_retention_trend");
const {adaptive,thirdManifest}=require("./allocation_adaptive_width");
const {scoreReading}=require("./allocation_recovery_scores");
const {priorVariance}=require("./allocation_interval_calibration");
const assert=require("node:assert/strict");
function sources(){
 const prior=[require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source,require("../fixtures/allocation_retention_trend.json").source,...require("../fixtures/allocation_recovery_reset.json").map(p=>p.source)];
 return Array.from({length:4},(_,i)=>{
   const source=thirdManifest("repeat-budget-v1/"+i,prior.flat());
   prior.push(source);
   return {id:19+i,source};
 });
}
function booking(every,mode){
 if(![5,10].includes(every)||!["end","middle","responsive"].includes(mode))throw RangeError("Invalid schedule");
 let due=0;
 return (day,h)=>{
   if((day-1)%every===0){
     const surprise=mode==="responsive"&&h.length>=3&&
       (priorVariance(h.slice(-1))>2)!==(priorVariance(h.slice(-3,-1))>2);
     due=day-1+(surprise?1:mode==="middle"?Math.ceil(every/2):every);
   }
   return day===due;
 };
}
function study({source,id},count=12){
 const first=new Map(),rows=[];
 runMixed(count,false,({cohort,pattern,factor,j,reports,readings,truth})=>{
   if(pattern!=="even")return;
   if(factor===1){first.set(j,{reports,readings});return;}
   const cut=49+(cohort-1+3*(id-19))%12;
   const low=first.get(j);
   for(const direction of ["rise","fall"]){
     const join=(a,b)=>direction==="rise"?a.slice(0,cut).concat(b.slice(cut)):b.slice(0,cut).concat(a.slice(cut));
     const predictions=adaptive(join(low.reports,reports),"controls");
     for(const every of [5,10])for(const outage of [false,true])for(const mode of ["end","middle","responsive"]){
       const policy=choices(join(low.readings,readings),every,outage,booking(every,mode));
       const days=policy.flatMap((p,i)=>p.completed?[i+1]:[]);
       assert.equal(days.length,(outage?100:120)/every);
       const wait=days.filter(day=>day>cut)[1]-cut;
       const row={cohort,j,cut,direction,every,outage,mode,days,wait,covered:0,width:0,interval:0};
       for(let i=cut;i<cut+60;i++){
         const {reset,method,window}=policy[i],p=predictions[i];
         const s=scoreReading(reset?p.base:p[window][method],truth[i][j]);
         for(const k of ["covered","width","interval"])row[k]+=s[k];
       }
       rows.push(row);
     }
   }
 },source);
 return {source,id,rows};
}
module.exports={booking,sources,study};
if(require.main===module){
 if(!isMainThread)parentPort.postMessage(study(workerData));
 else Promise.all(sources().map(p=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename,{workerData:p});
   let data;
   w.once("message",x=>data=x);
   w.once("error",reject);
   w.once("exit",code=>code||!data?reject(Error("Incomplete simulation")):resolve(data));
 }))).then(data=>require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_repeat_budget.json"),JSON.stringify(data))).catch(e=>{console.error(e);process.exitCode=1;});
}
