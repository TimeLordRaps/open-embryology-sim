"use strict";
const assert=require("node:assert/strict");
const {jointCohort,sequencePlan}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
// Zero-cost visits must still count as past access.
{
 const free=jointCohort({...inputs,...block(2)[0],visitResources:[0,0,0,0,6],sequenceBudget:10,
   hospitalBudget:0,arrivalWeeks:1,hospitalSlots:50,
   operatingResources:{usual:{operators:2,scanners:2,hours:8,days:5,minutes:30},weeks:{}}}).sequence.hospital;
 const reached=run=>run.cases.filter(c=>c.masks.some(Boolean)).length;
 assert.equal(free.firstAccess.fixed.spent,0);
 assert(reached(free.firstAccess.fixed)>reached(free.retained.fixed));
}
const rows=[];
for(const batch of block(2)){
 const base={...inputs,...batch,sequenceBudget:10,hospitalSlots:65,arrivalWeeks:6};
 const cohort=jointCohort(base);
 for(const hospitalBudget of [1800,3750]){
   function run(swap,weeklySlots={}){
     const usual={operators:2,scanners:2,hours:8,days:5,minutes:30,extraMinutes:15};
     const weeks={};
     for(const week of [5,6])weeks[week]={operatorSkills:[0,7],scannerSkills:[7,0],...(swap?{scannerOrder:[2,1]}:{})};
     const config={...base,hospitalBudget,weeklySlots,operatingResources:{usual,weeks}};
     const h=sequencePlan({...cohort,inputs:config}).hospital;
     for(const variant of [h,h.single,h.repacked,h.tightest,h.retained,h.firstAccess,h.followUp])for(const order of ["rotation","fixed"]){
       const result=variant[order];
       assert(result.spent<=hospitalBudget);
       for(const r of result.rounds){
         const outage=[5,6].includes(r.calendarWeek);
         const ends=new Map();
         assert.equal(r.served,r.bookings.length);
         for(const b of r.bookings.slice().sort((a,b)=>a.start-b.start)){
           const operator=b.pair,scanner=r.resources.scannerOrder?.[b.pair-1]??b.pair;
           assert.equal(scanner,outage&&swap?3-operator:operator);
           if(outage)assert(operator===2&&scanner===1);
           for(const resource of ["operator"+operator,"scanner"+scanner]){
             const key=resource+"/"+b.day;
             assert((ends.get(key)??0)<=b.start&&b.start<b.end&&b.end<=480);
             ends.set(key,b.end);
           }
         }
       }
     }
     return h;
   }
   const baseline=run(false).retained,recovery=run(true),swapped=recovery.retained;
   const shifted=run(true,{1:58,10:72}).retained;
   for(const order of ["rotation","fixed"]){
     const a=baseline[order],b=swapped[order];
     const visits=r=>r.rounds.reduce((n,w)=>n+w.served,0);
     const during=r=>r.rounds.filter(w=>[5,6].includes(w.calendarWeek)).reduce((n,w)=>n+w.served,0);
     assert.equal(during(a),0);
     const reached=r=>new Set(r.cases.filter(c=>c.masks.some(Boolean)).map(c=>c.path));
     const left=reached(a),right=reached(b);
     const lostVisits=a.cases.flatMap((c,i)=>{
       const after=b.cases[i];
       assert.equal(c.path,after.path);
       if(!left.has(c.path)||right.has(c.path))return [];
       return c.calendarWeeks.flatMap((week,t)=>{
         if(!c.masks[t])return [];
         const denial=after.denials.find(d=>d.calendarWeek===week);
         return [{path:c.path,week,denial:denial??null}];
       });
     });
     function compare(candidate){
       const served=reached(candidate);
       const target=new Set([...left,...right]);
       const n=c=>c.masks.filter(Boolean).length;
       return {missedUnion:[...target].filter(p=>!served.has(p)),
         gained:[...served].filter(p=>!right.has(p)),lost:[...right].filter(p=>!served.has(p)),
         fewer:candidate.cases.filter((c,i)=>n(c)<n(b.cases[i])).length,
         net:visits(candidate)-visits(b),spending:candidate.spent-b.spent,
         error:candidate.meanError-b.meanError};
     }
     const transfer=compare(shifted[order]),priority=compare(recovery.firstAccess[order]);
     const first=recovery.firstAccess[order],follow=recovery.followUp[order];
     const counts=new Map();
     for(const r of follow.rounds){
       let previous=0;
       for(const job of r.bookings){
         const n=counts.get(job.path)??0;
         assert(Math.min(2,n)>=previous);
         previous=Math.min(2,n);
         counts.set(job.path,n+1);
       }
     }
     const continuity={...follow.coverageChanges,error:follow.meanError-first.meanError,spending:follow.spent-first.spent};
     for(const [threshold,gain,loss] of [[1,"firstGained","firstLost"],[2,"gained","lost"],[3,"thirdGained","thirdLost"]]){
       const old=new Set(first.cases.filter(c=>c.masks.filter(Boolean).length>=threshold).map(c=>c.path));
       const now=new Set([...counts].filter(([,n])=>n>=threshold).map(([id])=>id));
       assert.deepEqual(new Set(continuity[gain]),new Set([...now].filter(p=>!old.has(p))));
       assert.deepEqual(new Set(continuity[loss]),new Set([...old].filter(p=>!now.has(p))));
     }
     rows.push({batch:batch.batch,hospitalBudget,order,lostVisits,transfer,priority,continuity,restored:during(b),net:visits(b)-visits(a),
       gained:[...right].filter(p=>!left.has(p)),lost:[...left].filter(p=>!right.has(p))});
   }
 }
}
console.log(JSON.stringify(rows));
