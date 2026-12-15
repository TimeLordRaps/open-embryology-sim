"use strict";
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {booking}=require("./allocation_repeat_budget");
const {runMixed}=require("./allocation_mixed_growth");
const {choices}=require("./allocation_retention_trend");
const {adaptive}=require("./allocation_adaptive_width");
const {scoreReading}=require("./allocation_recovery_scores");

function schedule(pairs,every,outage,mode,cap,flex){
 if(pairs.length!==12||pairs.some(a=>a.length!==120)||!Number.isInteger(cap)||cap<1||cap>12||
   typeof flex!=="boolean"||typeof outage!=="boolean")throw RangeError("Invalid staffing");
 const history=pairs.map(()=>[]),days=pairs.map(()=>[]),load=Array(120).fill(0);
 let moved=0;
 for(let start=0;start<120;start+=every){
   if(outage&&start>=60&&start<80)continue;
   // Each slot repeats that day's arriving case. Decide the whole block before reading any new pair.
   const order=pairs.map((_,i)=>i);
   const offset=start/every%12;
   order.sort((i,j)=>days[i].length-days[j].length||(i-offset+12)%12-(j-offset+12)%12);
   const dates=Array.from({length:every},(_,i)=>start+i+1);
   for(const i of order){
     const request=booking(every,mode);
     const due=dates.find(d=>request(d,history[i]));
     const candidates=flex?[...dates].sort((a,b)=>Math.abs(a-due)-Math.abs(b-due)||a-b):[due];
     const date=candidates.find(d=>load[d-1]<cap);
     if(date){
       days[i].push(date);
       load[date-1]++;
       moved+=+(date!==due);
     }
   }
   for(const i of order){
     const date=days[i].at(-1);
     if(date>start)history[i].push(pairs[i][date-1]);
   }
 }
 return {days,load,moved};
}
function study({id,source},calendar=null){
 const inputs={rise:[],fall:[]},first=new Map(),rows=[];
 runMixed(12,false,({cohort,pattern,factor,j,reports,readings,truth})=>{
   if(pattern!=="even")return;
   if(factor===1){first.set(j,{reports,readings});return;}
   const cut=49+(cohort-1+3*(id-19))%12,low=first.get(j);
   for(const direction of ["rise","fall"]){
     const join=(a,b)=>direction==="rise"?a.slice(0,cut).concat(b.slice(cut)):b.slice(0,cut).concat(a.slice(cut));
     const set=inputs[direction];
     const c=set[cohort-1]??={cut,pairs:join(low.readings,readings),metrics:[]};
     c.metrics.push({predictions:adaptive(join(low.reports,reports),"controls"),truth:truth.map(x=>x[j])});
   }
 },source);
 for(const [direction,cases] of Object.entries(inputs))for(const every of [5,10])for(const outage of [false,true])
 for(const mode of ["end","middle","responsive"])for(const cap of [1,2,3,4,6,12])for(const flex of [false,true]){
   if(calendar&&outage)continue;
   for(const scenario of calendar?calendar.scenarios:[null]){
   const pairs=cases.map(c=>c.pairs);
   const {days,load,moved}=calendar?calendar.allocate(pairs,every,mode,cap,flex,scenario):schedule(pairs,every,outage,mode,cap,flex);
   const results=cases.map(({pairs,cut,metrics},index)=>{
     const done=days[index],policy=choices(pairs,every,outage,d=>done.includes(d));
     const second=done.filter(d=>d>cut)[1];
     const row={days:done,wait:second<cut+60?second-cut:null,interval:0,covered:0};
     for(let i=cut;i<cut+60;i++)for(const {predictions,truth} of metrics){
       const {reset,window,method}=policy[i],p=predictions[i];
       const s=scoreReading(reset?p.base:p[window][method],truth[i]);
       row.interval+=s.interval;
       row.covered+=s.covered;
     }
     return row;
   });
   rows.push({id,direction,every,outage,mode,cap,flex,moved,peak:Math.max(...load),results,...(calendar?{...scenario,load}:{})});
   }
 }
 return rows;
}
module.exports={schedule,study};
if(require.main===module){
 if(!isMainThread)parentPort.postMessage(study(workerData));
 else Promise.all(require("../fixtures/allocation_repeat_budget.json").map(({id,source})=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename,{workerData:{id,source}});
   let data;
   w.once("message",x=>data=x);
   w.once("error",reject);
   w.once("exit",code=>code||!data?reject(Error("Incomplete simulation")):resolve(data));
 }))).then(data=>require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_shared_repeats.json"),JSON.stringify(data.flat()))).catch(e=>{console.error(e);process.exitCode=1;});
}
