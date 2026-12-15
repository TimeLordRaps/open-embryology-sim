"use strict";
const assert=require("node:assert/strict");
const {jointCohort,sequencePlan}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const start=Number(process.argv[2]??1);
assert([1,5].includes(start));
const rows=[];
for(const batch of Array.from({length:4},(_,i)=>start+i).flatMap(block)){
 const base={...inputs,...batch,sequenceBudget:10,interruptionWeeks:2};
 const cohort=jointCohort(base);
 function run(delay,noise,monitorDelayWeeks){
   return sequencePlan({...cohort,inputs:{...base,reportDelayWeeks:delay,monitorDelayWeeks},stress:{...cohort.stress,noise}}).calibration.temporary;
 }
 if(!rows.length)for(const invalid of [-1,4,.1,null,"1"]){
   assert.throws(()=>run(invalid,3),RangeError);
   assert.throws(()=>run(3,3,invalid),RangeError);
 }
 for(const delay of [3,0]){
  let reference;
  for(const monitorDelay of [3,0]){
   const control=run(delay,3,monitorDelay),test=run(delay,10,monitorDelay);
   const fixed=test.paths.map(p=>p.forecasts.map(f=>[f.used,f.means,f.widths]));
   if(reference)assert.deepEqual(fixed,reference);
   reference=fixed;
   const {timing,paths,decisions}=test;
   assert.deepEqual(control.timing,timing);
   assert.deepEqual(control.decisions.slice(0,11),decisions.slice(0,11));
   let missing=0,usable=0,tooLate=0;
   paths.forEach((p,i)=>{
     for(const {t,d,available,reported} of p.arrivals){
       const issue=p.forecasts[t].issued;
       const expected=(7*i+3*(3*t+d))%5===0?null:issue+Math.min(delay,(3*i+3*t+d)%4);
       assert.equal(available,expected);
       assert.equal(reported,expected===null?null:issue+Math.min(monitorDelay,(3*i+3*t+d)%4));
       const collected=p.forecasts[t].calendarWeek;
       if(t===0||![11,12].includes(collected))continue;
       if(available===null)missing++;
       else if(collected+reported-issue<12)usable++;
       else tooLate++;
     }
   });
   assert.deepEqual(timing,{scheduled:missing+usable+tooLate,missing,usable,tooLate,lastDecision:12});
   for(const method of ["noise","guardedNoise","recentNoise","windowNoise"]){
     const high=run=>run.decisions.find(r=>r.week===12)[method]>=7;
     const paired=high(test)&&!high(control);
     const falseHigh=control.decisions.some(r=>r.week>=11&&r[method]>=7);
     const field={noise:"estimated",guardedNoise:"guarded",recentNoise:"recent",windowNoise:"windowed"}[method];
     const meanError=key=>test.phases.reduce((n,p)=>n+p.count*p[key].error,0)/test.phases.reduce((n,p)=>n+p.count,0);
     rows.push({batch,delay,monitorDelay,timing,method,paired,error:meanError(field),fixedError:meanError("fixed"),falseHigh,falseAtDecision:high(control),
       before:decisions[10][method],decision:decisions[11][method],priorCount:decisions[11].priorCount});
   }
 }
}
}
const summary=[];
for(const delay of [3,0])for(const monitorDelay of [3,0])for(const method of ["noise","guardedNoise","recentNoise","windowNoise"]){
 const subset=rows.filter(r=>r.delay===delay&&r.monitorDelay===monitorDelay&&r.method===method);
 const count=key=>subset.filter(r=>r[key]).length;
 summary.push({delay,monitorDelay,method,error:subset.reduce((n,r)=>n+r.error,0)/subset.length,fixedError:subset.reduce((n,r)=>n+r.fixedError,0)/subset.length,n:subset.length,paired:count("paired"),falseHigh:count("falseHigh"),falseAtDecision:count("falseAtDecision"),
   usable:subset.reduce((n,r)=>n+r.timing.usable,0),scheduled:subset.reduce((n,r)=>n+r.timing.scheduled,0)});
}
console.log(JSON.stringify({start,rows,summary}));
