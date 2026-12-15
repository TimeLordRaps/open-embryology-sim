"use strict";
const {scannerStudy}=require("./scanner_cohort");
const {lateReports}=require("./allocation_forecasts");
const {createReplay}=require("./allocation_rolling");
const {continueScans}=require("./allocation_continuation");

function summarize(run){
 const values=Object.entries(run.scenarios).map(([assumption,visits])=>{
   const errors=visits.flatMap(v=>v.metrics.map(m=>m.both));
   const mean=errors.reduce((a,b)=>a+b,0)/errors.length;
   if(!Number.isFinite(mean))throw Error("Invalid staffing forecast");
   return {assumption,mean};
 });
 if(values.length!==22)throw Error("Incomplete staffing assumptions");
 const worst=values.reduce((a,b)=>a.mean>=b.mean?a:b);
 return {...worst,average:values.reduce((n,v)=>n+v.mean,0)/values.length};
}

// Only scores are cached. The chosen plan's detailed forecast is replayed
// separately and checked against this screening pass.
function staffingScore(report,data,extra,lag,batch=1,records=null){
 const studies=report.people.map((person,i)=>{
   const base=report.schedules[0].results[i].study;
   const inputs={...base.inputs,batch,reportWeeks:undefined};
   const readings=scannerStudy(inputs).example.revisions.at(-1).visible;
   // scannerStudy offsets its seed internally. The growth ensemble takes a
   // raw seed, so provide the batch-specific value there exactly once.
   const seeds=require("./joint_cohort").jointBatch(inputs.seed,batch,inputs.block);
   const study={...base,inputs:{...inputs,seed:seeds.seed}};
   if(records)records.push({name:person.name,initialSeed:seeds.seed,
     initialNoiseSeed:(seeds.noiseSeed+Math.imul(inputs.noiseStream||0,0x27d4eb2d))>>>0,readings});
   return {study,person,readings,replay:createReplay(study,readings),cache:new Map()};
 });
 const queues=new Map();
 return (plan,observed)=>{
   let maximum=-Infinity,witness,sum=0,count=0;
   const cases=report.people.map(p=>({name:p.name,maximum:-Infinity,sum:0}));
   for(const [pair,outcome] of observed.outcomes.entries()){
     const key=JSON.stringify([plan.scan,outcome.surge,outcome.order]);
     if(!queues.has(key)){
       const q=continueScans(report,data,plan,outcome,extra,lag,false);
       queues.set(key,studies.map(({study,person,readings,replay,cache},i)=>{
         const follow=q.cases[i].map(row=>row.map(t=>t.gestationalRelease));
         // Only visibility at review and at each prediction affects the
         // original readings. Exact follow-up dates also determine update order.
         const cutoffs=[q.due,...q.cases[i].map(row=>row[0].submitted-1)];
         const signature=JSON.stringify([cutoffs.map(w=>q.initial[i].map(t=>t<=w)),follow]);
         if(!cache.has(signature)){
           const late=lateReports(study,person,q.initial[i],q.due,readings);
           const run=replay(late,follow);
           if(records)Object.assign(records[i],{checkSeed:run.checkSeed,noiseSeed:run.noiseSeed});
           cache.set(signature,summarize(run));
         }
         return cache.get(signature);
       }));
     }
     for(const [i,s] of queues.get(key).entries()){
       if(s.mean>maximum){
         maximum=s.mean;
         witness={pair,surge:outcome.surge,pause:outcome.pause,person:i,name:report.people[i].name,assumption:s.assumption};
       }
       cases[i].maximum=Math.max(cases[i].maximum,s.mean);
       cases[i].sum+=s.average;
       sum+=s.average;
       count++;
     }
   }
   const result={maximum,average:sum/count,witness,comparisons:count*22};
   if(records)result.cases=cases.map(c=>({name:c.name,maximum:c.maximum,average:c.sum/observed.outcomes.length}));
   return result;
 };
}
function verifyWinner(observed,score){
 let maximum=-Infinity,sum=0,count=0;
 const {selected,runs}=observed.rollingSchedules;
 for(const outcome of observed.outcomes){
   for(const id of selected[outcome.queueKey]){
     const s=summarize(runs[id]);
     maximum=Math.max(maximum,s.mean);
     sum+=s.average;
     count++;
   }
 }
 if(!count||maximum!==score.maximum||sum/count!==score.average||count*22!==score.comparisons)
   throw Error("Staffing score disagrees with selected weekly replay");
}
// Hold the hospital clock, laboratory decisions and seed streams fixed.
// Change only the growth inputs and rebuild gestational visit calendars.
function referenceTable(){
 const source=require("node:fs").readFileSync(require.resolve("./reference_data.js"),"utf8").trim();
 const prefix="const growthReference = ";
 if(!source.startsWith(prefix)||!source.endsWith(";"))throw Error("Unexpected reference table");
 return JSON.parse(source.slice(prefix.length,-1));
}
function profileReport(report,group){
 const reference=referenceTable();
 const {measurements}=require("./growth");
 if(!["sizes","earlier","later"].includes(group))throw RangeError("Unknown profile group");
 const people=report.people.map((p,i)=>{
   const week=group==="sizes"?p.anchor.week:(group==="earlier"?16:20)+i%4;
   const column=1+(i+1)%3;
   const sizes=measurements.map(m=>reference[m].rows.find(row=>row[0]===week)?.[column]);
   if(!sizes.every(Number.isFinite))throw Error("Incomplete starting measurements");
   const step=report.schedules[0].results[i].study.inputs.step;
   return {...p,anchor:{week,sizes},percentile:[10,50,90][column-1],first:week+step};
 });
 const results=people.map((p,i)=>{
   const inputs={...report.schedules[0].results[i].study.inputs,anchor:p.anchor,reportWeeks:undefined};
   return {study:{inputs,weeks:[1,2,3].map(n=>p.anchor.week+n*inputs.step)}};
 });
 return {people,schedules:[{results}]};
}
function profileComparison(report,data,extra,lag,prior,chosen,control){
 const describe=r=>r.people.map((p,i)=>{
   const {inputs,weeks}=r.schedules[0].results[i].study;
   return {name:p.name,anchor:p.anchor,percentile:p.percentile,first:p.first,visits:1+Math.floor((40-weeks[2])/inputs.step)};
 });
 const groups=[{...control,group:"original",profiles:describe(report)}];
 for(const group of ["sizes","earlier","later"]){
   const changed=profileReport(report,group),records=[];
   const score=staffingScore(changed,data,extra,lag,control.batch,records);
   const before=score(prior.plan,prior.policy),after=score(chosen.plan,chosen.policy);
   groups.push({group,profiles:describe(changed),records,batch:control.batch,before,after,
     maximumChange:after.maximum-before.maximum,averageChange:after.average-before.average});
 }
 return groups;
}
// Isolate input sensitivity from queue timing. Keep check outcomes fixed
// when perturbing one reading, but regenerate them for a new anchor.
function sensitivity(report,groups){
 const {baselineSamples}=require("./allocation_ensemble");
 const {measurements}=require("./growth");
 const count=1024,reference=referenceTable();
 const {compareSize}=require("./allocation_size");
 const cases=report.people.map((person,i)=>{
   const {inputs,weeks}=report.schedules[0].results[i].study;
   function sample(group,metric=-1,offset=0){
     const {initialSeed,readings}=group.records[i];
     const visible=readings.map(row=>row.slice());
     if(metric>=0)visible[1][metric]+=offset;
     return baselineSamples({...inputs,seed:initialSeed,anchor:group.profiles[i].anchor},weeks,visible,count);
   }
   const base=sample(groups[0]),rotated=sample(groups[1]);
   const variants=measurements.flatMap((measurement,j)=>[-3,3].map(offset=>({
     measurement,offset,run:sample(groups[0],j,offset)
   })));
   const mean=values=>values.reduce((s,v)=>s+v,0)/values.length;
   const visits=base.visits.map(({week,metrics},k)=>({
     week,metrics:metrics.map(({mean:forecast},j)=>{
       const outcomes=base.truth[k][j];
       const error=(values,x)=>mean(values.map(y=>Math.abs(y-x)));
       const alternative=rotated.visits[k].metrics[j].mean;
       return {measurement:measurements[j],forecast,outcome:mean(outcomes),error:error(outcomes,forecast),
         rotatedForecast:alternative,rotatedOutcome:mean(rotated.truth[k][j]),
         rotatedError:error(rotated.truth[k][j],alternative),
         variants:variants.map(({measurement,offset,run})=>{
           const prediction=run.visits[k].metrics[j].mean;
           return {measurement,offset,forecast:prediction,error:error(outcomes,prediction)};
         })};
     })
   }));
   return {name:person.name,readingWeek:weeks[1],visits,
     sizeModels:[base,rotated].map((run,iGroup)=>compareSize(run,weeks[1],groups[iGroup].records[i].readings[1],reference))};
 });
 const {robustness}=require("./allocation_size");
 const holdout=require("./allocation_holdout").evaluateHoldout({earlier:profileReport(report,"earlier"),later:profileReport(report,"later")},reference);
 return {count,cases,holdout,robustness:[0,1].map(i=>robustness(cases.map(c=>c.sizeModels[i])))};
}
function validateBatches(report,data,extra,lag,prior,chosen){
 const batches=[];
 for(const batch of [2,3,4,5]){
   const records=[];
   const score=staffingScore(report,data,extra,lag,batch,records);
   const before=score(prior.plan,prior.policy),after=score(chosen.plan,chosen.policy);
   batches.push({batch,records,before,after,maximumChange:after.maximum-before.maximum,
     averageChange:after.average-before.average});
 }
 const groups=profileComparison(report,data,extra,lag,prior,chosen,batches[0]);
 return {selectionBatch:1,batches,groups,sensitivity:sensitivity(report,groups),improved:batches.filter(b=>b.maximumChange<0).length,
   worsened:batches.filter(b=>b.maximumChange>0).length};
}
module.exports={referenceTable,sensitivity,profileReport,staffingScore,verifyWinner,validateBatches};
