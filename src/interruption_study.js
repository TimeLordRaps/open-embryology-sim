"use strict";
const assert=require("node:assert/strict");
const {jointCohort,sequencePlan}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const rows=[];
const methods={estimated:"noise",guarded:"guardedNoise",recent:"recentNoise",windowed:"windowNoise",matched:"matchedNoise"};
const start=Number(process.argv[2]??1);
assert([1,5].includes(start));
for(const batch of Array.from({length:4},(_,i)=>start+i).flatMap(block)){
 const base={...inputs,...batch,sequenceBudget:10};
 const cohort=jointCohort(base);
 let control;
 for(const noise of [3,10]){
   let reference;
   for(const duration of noise===3?[8]:[8,4,2]){
     const c=sequencePlan({...cohort,inputs:{...base,interruptionWeeks:duration},stress:{...cohort.stress,noise}}).calibration;
     const {decisions,phases,onset,recovery,paths}=c.temporary;
     assert.equal(recovery,onset+duration);
     for(const row of decisions)row.matchedNoise=row.recentGain>=3?row.recentNoise:base.noise;
     reference??=c.temporary;
     if(noise===3)control=decisions;
     assert.deepEqual(decisions.filter(r=>r.week<=onset),control.filter(r=>r.week<=onset));
     const early=run=>run.decisions.filter(r=>r.week<=recovery);
     assert.deepEqual(early(c.temporary),early(reference));
     for(const [i,path] of paths.entries()){
       for(const [j,f] of path.forecasts.entries()){
         if(f.calendarWeek<recovery)assert.deepEqual(f,reference.paths[i].forecasts[j]);
         const row=decisions.find(d=>d.week===f.calendarWeek);
         if(row.priorCount<48){
           assert.equal(row.recentNoise,base.noise);
           assert.equal(row.windowNoise,base.noise);
         }
         if(row.windowCount!==row.priorCount){
           assert([24,48,72,96].includes(row.windowCount)&&row.priorCount-row.windowCount>=24);
           assert(row.splitGain>=3);
         }else assert.equal(row.splitGain,0);
         if(row.windowNoise===base.noise)assert.deepEqual(f.windowed.means,f.means);
         if(row.recentNoise===base.noise)assert.deepEqual(f.recent.means,f.means);
       }
     }
     for(const [method,key] of Object.entries(methods)){
       const high=decisions.find(r=>r.week>=onset&&r[key]>=7);
       const paired=decisions.find((r,i)=>r.week>onset&&r.week<recovery&&r[key]>=7&&control[i][key]<7);
       const back=high&&decisions.find(r=>r.week>=recovery&&r.week>high.week&&r[key]<=3);
       const sustained=high&&decisions.find((r,i)=>r.week>=recovery&&r.week>high.week&&
         i+2<decisions.length&&decisions.slice(i,i+3).every(v=>v[key]<=3));
       rows.push({batch,noise,duration,method,paired:paired?.week??null,high:high?.week??null,back:back?.week??null,
         sustained:sustained?.week??null,during:phases[1][method]?.error??null,after:phases[2][method]?.error??null});
     }
   }
 }
}
const summary=[];
for(const duration of [2,4,8])for(const noise of [3,10])for(const method of Object.keys(methods)){
 const group=rows.filter(r=>r.duration===duration&&r.noise===noise&&r.method===method);
 if(!group.length)continue;
 const count=f=>group.filter(f).length;
 const mean=k=>method==="matched"?null:group.reduce((a,r)=>a+r[k],0)/group.length;
 summary.push({duration,noise,method,ever:count(r=>r.high!==null),onTime:count(r=>r.high!==null&&r.high<11+duration),
   paired:count(r=>r.paired!==null),sustained:count(r=>r.sustained!==null),during:mean("during"),after:mean("after")});
}
console.log(JSON.stringify({start,summary,rows}));
