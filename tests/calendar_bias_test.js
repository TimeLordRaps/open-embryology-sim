"use strict";
const assert=require("node:assert/strict");
const {calendarBiasStudy,calendarOffsets}=require("../src/calendar_bias");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const {compareCalendarSchedules}=require("../src/calendar_histories");
const plans=[0,1].map(()=>Array(4).fill(firstPlan));
const c=scanCalendar(plans,-2,50,6,0,false,null,20);
const before=JSON.stringify(c);
assert.deepEqual(calendarOffsets([[2,-1,3,5],[-2,0,1],[]]),[-2.5,-0,null]);
assert.throws(()=>calendarOffsets([[NaN]]));
const study=calendarBiasStudy(c,2,2);
assert.equal(JSON.stringify(c),before);
assert.equal(new Set([...study.training,...study.testing]).size,100);
assert.equal(study.results.length,9);
for(const r of study.results){
 assert.equal(r.trainingCount,2000);
 assert.equal(r.test.n,2000);
 assert.equal(r.transfer.n,1000);
 assert.deepEqual(r.runs.map(x=>x.seed),study.testing);
 assert(r.test.adjusted<r.test.last);
 assert(r.transfer.adjusted>r.transfer.last);
}
const femur=study.results[6];
const rows=seed=>compareCalendarSchedules(c,seed,2,2).schedules[0].metrics[2].rows;
const diffs=study.training.flatMap(seed=>rows(seed).map(r=>r.observed-r.after)).sort((a,b)=>a-b);
assert.equal(femur.offset,(diffs[999]+diffs[1000])/2);
const errors=study.testing.flatMap(seed=>rows(seed).map(r=>Math.abs(r.observed-(r.after+femur.offset))));
assert(Math.abs(errors.reduce((s,v)=>s+v,0)/errors.length-femur.test.adjusted)<1e-10);
const empty=calendarBiasStudy(scanCalendar(plans.map(p=>p.map(v=>({...v,budget:0}))),0,0,0,0,false),2,2);
assert(empty.results.every(r=>r.offset===null&&r.test.n===0&&r.test.adjusted===null&&r.transfer.improved===null));
console.log("Matched and transfer checks passed",femur);
const {adaptiveCalendarErrors,adaptiveCalendarStudy}=require("../src/calendar_bias");
const offsets=new Map([["a",0],["b",8],["c",9]]);
const events=["a","b","c"].map(id=>({id,to:24*168,release:32*168,after:11,observed:22,week:32}));
const check=()=>adaptiveCalendarErrors(events,offsets);
assert.deepEqual(check().map(x=>x.n),[0,0,1]);
assert.equal(check()[2].adjustment,1);
events[1].observed=900;
assert.equal(check()[2].adjustment,1);
events[0].release++;
assert.equal(check()[1].n,0);
assert.throws(()=>adaptiveCalendarErrors([...events,events[0]],offsets));
const paired=adaptiveCalendarStudy(c,2,2);
assert.equal(new Set([...paired.training,...paired.testing]).size,100);
for(const r of paired.results){
 for(const key of ["logistic","increments"]){
   const rows=r.runs.flatMap(x=>x[key]);
   assert.equal(rows.length,1000);
   assert.equal(r[key].withHistory.count,571);
   for(const run of r.runs)for(const x of run[key]){
     const prior=run[key].filter(y=>y.released<x.issued).map(y=>-y.error).sort((a,b)=>a-b);
     const n=prior.length;
     const median=n?(prior[Math.floor(n/2)]+prior[Math.floor((n-1)/2)])/2:0;
     assert.equal(x.n,n);
     assert.equal(x.adjustment,median*n/(n+10));
   }
 }
 assert(r.logistic.all.adaptive<r.logistic.all.original);
 assert(r.increments.all.adaptive>r.increments.all.original);
}
console.log("Matched calendar clocks, independent median reconstruction and release exclusions passed");
const {selectCalendarCorrections,calendarCorrectionScores}=require("../src/calendar_bias");
assert.equal(new Set([...paired.training,...paired.testing,...paired.evaluation]).size,200);
function decision(errors){
 const prior=errors.map((error,i)=>({error,issued:-1,released:i}));
 return selectCalendarCorrections([...prior,{issued:errors.length,released:99,error:1,adjustment:-1}]).at(-1);
}
assert.equal(decision(Array(5).fill(1)).reason,"too few");
assert.equal(decision(Array(6).fill(-1)).reason,"apply");
assert.equal(decision([...Array(8).fill(1),0,-1]).reason,"apply");
assert.equal(decision([...Array(7).fill(1),0,0,-1]).reason,"mixed");
assert.equal(calendarCorrectionScores([]).selective,null);
for(const r of paired.results){
 for(const g of r.comparisons){
   const events=r.challenge.flatMap(run=>run[g.key]);
   assert.equal(g.all.count,2000);
   assert.equal(g.late.count,1000);
   assert.equal(g.all.applied+g.all.tooFew+g.all.mixed,2000);
   let total=0;
   for(const run of r.challenge){
     const rows=run[g.key];
     for(const e of rows){
       const errors=rows.filter(x=>x.released<e.issued).map(x=>x.error);
       const same=errors.filter(x=>Math.sign(x)===-Math.sign(e.adjustment)&&x!==0).length;
       const apply=errors.length>=6&&same/errors.length>=.8;
       assert.equal(e.selected,apply?e.adjustment:0);
       total+=Math.abs(e.error+e.selected);
       if(g.key==="switched"){
         const reference=run[Number(e.id.split("/")[1])<=10?"logistic":"increments"];
         assert.equal(e.error,reference.find(x=>x.id===e.id).error);
       }
     }
   }
   assert(Math.abs(total/2000-g.all.selective)<1e-10);
   if(g.key==="switched")console.log(r.metric,g.late);
 }
}
const sample=paired.results[0].challenge[0].logistic;
const last=sample.at(-1);
const changed=sample.map(x=>x.released>=last.issued?{...x,error:1e6,released:last.issued}:x);
assert.equal(selectCalendarCorrections(changed).at(-1).support,last.support);
const {calendarRecentOffset}=require("../src/calendar_bias");
const past=[{released:0,error:4},{released:168,error:-2},{released:336,error:500}];
const recent=calendarRecentOffset(past,336,168);
assert.equal(recent.mass,.75);
assert.equal(recent.offset,1.5/10.75);
assert.deepEqual(calendarRecentOffset(past,0,168),{mass:0,offset:0});
assert.equal(calendarRecentOffset([{released:0,error:1},{released:0,error:5}],168,168).offset,-3/11);
assert.throws(()=>calendarRecentOffset(past,336,0));
for(const r of paired.results){
 assert.equal(new Set([...paired.training,...paired.testing,...paired.evaluation,...r.recency.seeds]).size,300);
 for(const g of r.recency.groups){
   assert.equal(g.all.count,1000);
   assert.equal(g.with.count,140);
   assert.equal(g.without.count,860);
   assert.equal(g.enough.count,0);
   assert.deepEqual(g.enough.weighted,[null,null]);
   assert.equal(g.all.applied,g.without.applied+g.with.applied);
   for(const key of ["weighted","shrinkOnly"])for(const i of [0,1])
     assert(Math.abs(g.all[key][i]-.14*g.with[key][i]-.86*g.without[key][i])<1e-10);
   if(g.key==="switched")console.log(r.metric,g.all);
 }
}
const {crossHorizonEvents}=require("../src/calendar_bias");
const {calendarHistories}=require("../src/calendar_histories");
const targets=[{id:"z",issued:10,released:100,error:7}];
const reports=[{id:"z",released:2,error:100},{id:"a",released:9,error:11},{id:"b",released:10,error:-500},{id:"c",released:20,error:900}];
const [probe]=crossHorizonEvents(targets,reports,()=>true);
assert.equal(probe.shortCount,1);
assert.equal(probe.earlyAdjustment,-1);
assert.equal(probe.lateAdjustment,0);
assert.equal(crossHorizonEvents(targets,reports,()=>false).length,0);
for(const result of paired.results){
 const study=result.horizons;
 assert.equal(new Set([...paired.evaluation,...result.recency.seeds,...study.seeds]).size,300);
 for(const g of study.groups){
   assert.equal(g.all.count,1000);
   assert.equal(g.all.shortNew,900);
   assert.equal(g.all.longNew,137);
   assert.equal(g.shortOnly.count,763);
   assert.equal(g.neither.count,100);
 }
 // Independently reconstruct switched scores using raw readings and forecast centers.
 let total=0,n=0;
 for(const seed of study.seeds){
   const histories=["logistic","increments"].map(k=>calendarHistories(c,result.metric,seed,2,k,2).histories);
   const jobs=Array.from({length:20},(_,i)=>{
     const records=histories[Number(i>=10)][2*i+1].records;
     const r=records[2],last=records[3];
     return {time:r.release+(i-2)*168,short:r.check.estimate.combined.mean-r.observed,
       long:last.check.estimate.combined.mean-last.observed};
   });
   for(const job of jobs.slice(10)){
     const sorted=jobs.filter(x=>x!==job&&x.time<job.time).map(x=>x.short).sort((a,b)=>a-b);
     const k=sorted.length;
     const median=k?(sorted[Math.floor(k/2)]+sorted[Math.floor((k-1)/2)])/2:0;
     total+=Math.abs(job.long-median*k/(k+10));n++;
   }
 }
 const switched=study.groups.find(g=>g.key==="switched");
 assert(Math.abs(total/n-switched.all.short)<1e-10);
 assert(switched.all.short>switched.all.original);
}
console.log("Cross-horizon timing and independent switched score reconstruction passed");
