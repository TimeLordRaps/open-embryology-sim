"use strict";
const assert=require("node:assert/strict");
const {jointCohort,sequencePlan}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const rows=[],monitor=[],levels=[1,3,4,5,6,7,10];
const firstBlock=Number(process.argv[2]??1);
assert([1,3].includes(firstBlock));
for(const batch of [...block(firstBlock),...block(firstBlock+1)]){
 const cohort=jointCohort({...inputs,...batch,sequenceBudget:10});
 const baseline=cohort.sequence;
 if(batch.block===1&&batch.batch===1){
   const empty=sequencePlan({...cohort,inputs:{...cohort.inputs,sequenceBudget:0}}).calibration.inputReplay;
   assert.equal(empty.scheduled,0);
   assert.equal(empty.feedback.reported,0);
   assert.equal(empty.feedback.alarm,null);
   assert.equal(empty.feedback.updated,0);
   assert.equal(empty.feedback.learned.changed,0);
   assert.equal(empty.feedback.guarded.changed,0);
   assert(Math.abs(empty.feedback.learned.absolute-empty.totals.delayed.absolute)<1e-8);
   for(const p of empty.paths)for(const f of p.forecasts){
     assert.deepEqual(f.learned.means,f.means);
     assert.deepEqual(f.learned.widths,f.widths);
   }
   assert.deepEqual(empty.feedback.scores.fixed,empty.feedback.scores.adaptive);
 }
 for(const noise of levels){
   const plan=sequencePlan({...cohort,stress:{...cohort.stress,noise}});
   assert.deepEqual(plan.visits,baseline.visits);
   const c=plan.calibration;
   const input=c.inputReplay;
   const temp=c.temporary;
   const control=baseline.calibration.temporary;
   assert.deepEqual(temp.decisions.slice(0,10),control.decisions.slice(0,10));
   assert.deepEqual(temp.phases[0].fixed.error,control.phases[0].fixed.error);
   if(noise===inputs.actualNoise){
     for(const [i,p] of temp.paths.entries()){
       const ref=input.paths[i];
       for(const [j,fc] of p.forecasts.entries()){
         for(const m of [0,1,2])assert(Math.abs(fc.means[m]-ref.forecasts[j].means[m])<1e-8);
       }
     }
   }
   assert.equal(temp.phases.reduce((n,p)=>n+p.count,0)*3,input.count);
   assert.equal(input.paths.length,c.testCount);
   const feedback=input.feedback;
   let last=inputs.noise;
   let returned=0;
   for(const row of feedback.timeline){
     assert.equal(row.priorCount,Math.min(128,returned));
     assert.equal(last,row.previousNoise);
     const allow=returned>=64&&Math.min(...row.gains)>0&&row.gains[0]+row.gains[1]>=2;
     assert.equal(row.guardedNoise,allow?row.noise:last);
     last=row.guardedNoise;
     if(returned<64)assert.equal(row.noise,inputs.noise);
     assert(feedback.learned.grid.includes(row.noise));
     returned+=row.received;
   }
   assert.equal(feedback.learned.changed,input.paths.flatMap(p=>p.forecasts).filter(f=>feedback.timeline[f.calendarWeek-1].noise!==inputs.noise).length);
   assert.equal(feedback.scores.fixed.inside,input.totals.delayed.inside);
   assert(feedback.scores.adaptive.inside>=feedback.scores.fixed.inside);
   assert.equal(feedback.reported,input.paths.flatMap(p=>p.arrivals).filter(a=>a.t>0&&a.available!==null).length);
   if(feedback.alarm===null)assert.deepEqual(feedback.scores.fixed,feedback.scores.adaptive);
   if(batch.block===1&&batch.batch===1&&noise===10){
     assert(feedback.updated>0);
     const missing=input.paths.find(p=>p.arrivals.some(a=>a.t>0&&a.available===null));
     const a=missing.arrivals.find(a=>a.t>0&&a.available===null);
     const copy=structuredClone(cohort);
     copy.selection.horizons[a.t-1].recoveryData.evaluation.find(r=>r.path===missing.path).reading[a.d]+=100;
     const retest=sequencePlan({...copy,stress:{...copy.stress,noise}}).calibration.inputReplay;
     assert.deepEqual(retest.feedback.timeline,feedback.timeline);
     assert.deepEqual(retest.paths,input.paths);
     assert.notEqual(retest.feedback.scores.fixed.score,feedback.scores.fixed.score);
   }
   assert(input.totals.timely.width<=input.totals.delayed.width+1e-8);
   assert(input.totals.delayed.width<=input.totals.discard.width+1e-8);
   if(batch.block===1&&batch.batch===1&&noise===3){
     const changed=structuredClone(cohort);
     const sample=input.paths.find(p=>p.arrivals.some(a=>a.t>0&&a.available!==null&&a.available>p.forecasts[a.t].issued&&a.available<=p.forecasts.at(-1).issued));
     const late=sample.arrivals.find(a=>a.t>0&&a.available!==null&&a.available>sample.forecasts[a.t].issued&&a.available<=sample.forecasts.at(-1).issued);
     const data=changed.selection.horizons[late.t-1].recoveryData.evaluation;
     data.find(r=>r.path===sample.path).reading[late.d]+=10;
     const altered=sequencePlan({...changed,stress:{...changed.stress,noise}}).calibration.inputReplay.paths.find(p=>p.path===sample.path);
     const early=p=>p.forecasts.filter(v=>v.issued<late.available);
     assert.deepEqual(early(sample),early(altered));
     assert.notDeepEqual(sample.forecasts,altered.forecasts);
   }
   const m=c.monitor;
   const d=m.delayed;
   assert.equal(d.reported+d.missing,c.testCount*c.rows.length);
   assert.equal(d.reported,d.timeline.reduce((n,r)=>n+r.received,0));
   const alert=d.timeline.find(r=>r.coverage!==null&&r.coverage<d.threshold);
   assert.equal(d.alarm,alert?.week??null);
   assert(d.timeline.every(r=>r.week>d.alarm||!r.refitted));
   if(!alert)assert.deepEqual(d.totals.fixed,d.totals.adaptive);
   if(noise!==inputs.actualNoise){
     const control=baseline.calibration.monitor.delayed;
     assert.deepEqual(d.timeline.slice(0,d.firstChanged-1),control.timeline.slice(0,d.firstChanged-1));
   }
   const alarm=m.replay.findIndex(r=>r.coverage!==null&&r.coverage<m.threshold)+1;
   assert.equal(m.alarm,alarm||null);
   for(const r of m.replay.slice(0,alarm||m.replay.length))assert.deepEqual(r.adaptive,r.fixed);
   monitor.push({batch,noise,temporary:{phases:temp.phases,decisions:temp.decisions},feedback,issueWeeks:[...new Set(input.paths.flatMap(p=>p.forecasts.map(f=>f.calendarWeek)))],inputTotals:input.totals,inputCount:input.count,delayed:d,alarm:m.alarm,falseAlert:Boolean(alarm&&(alarm<=m.unchanged||noise===inputs.actualNoise)),
     delay:alarm>m.unchanged&&noise!==inputs.actualNoise?alarm-m.unchanged:null,...m.summary});
   assert.equal(c.firstTest,c.firstFit+c.fitCount);
   assert.equal(c.testCount,188);
   for(const [i,r] of c.rows.entries()){
     assert.deepEqual(r.original,baseline.calibration.rows[i].original);
     assert.deepEqual(r.originalFit,baseline.calibration.rows[i].originalFit);
     assert.equal(r.stale.width,r.originalFit.width);
     if(noise===inputs.actualNoise){
       assert.equal(r.stale.inside,r.refit.inside);
       assert(Math.abs(r.stale.width-r.refit.width)<1e-9);
     }
   }
   for(const key of ["original","originalFit","shift","stale","refit"]){
     const mean=f=>c.rows.reduce((a,r)=>a+r[key][f],0)/c.rows.length;
     rows.push({batch,noise,key,coverage:mean("inside")/c.testCount,width:mean("width"),score:mean("intervalScore")});
   }
 }
}
const summary=[];
for(const noise of levels)for(const key of ["shift","stale","refit"]){
 const group=rows.filter(r=>r.noise===noise&&r.key===key);
 const mean=f=>group.reduce((a,r)=>a+r[f],0)/group.length;
 summary.push({noise,key,coverage:mean("coverage"),width:mean("width"),score:mean("score")});
}
const detection=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise);
 const mean=(method,key)=>group.reduce((n,r)=>n+r[method][key],0)/group.length;
 const delays=group.map(r=>r.delay).filter(d=>d!==null);
 return {noise,delays,falseAlerts:group.filter(r=>r.falseAlert).length,
   fixed:mean("fixed","coverage"),adaptive:mean("adaptive","coverage"),
   oldScore:mean("fixed","intervalScore"),newScore:mean("adaptive","intervalScore")};
});
const delayed=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise).map(r=>r.delayed);
 const mean=(key,field)=>group.reduce((n,d)=>n+d.totals[key][field]/d.count,0)/group.length;
 return {noise,alerts:group.filter(d=>d.alarm!==null).length,
   premature:group.filter(d=>d.alarm!==null&&d.alarm<d.firstChanged).length,
   weeks:group.filter(d=>d.alarm!==null).map(d=>d.alarm-d.firstChanged),
   fixed:mean("fixed","inside"),adaptive:mean("adaptive","inside"),
   oldScore:mean("fixed","score"),newScore:mean("adaptive","score")};
});
const inputResults=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise);
 const mean=(key,metric)=>group.reduce((n,r)=>n+r.inputTotals[key][metric]/r.inputCount,0)/group.length;
 return {noise,...Object.fromEntries(["timely","discard","delayed"].map(key=>[key,{
   error:mean(key,"absolute"),width:mean(key,"width"),coverage:mean(key,"inside")}]))};
});
const feedbackResults=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise);
 const mean=(method,key)=>group.reduce((n,r)=>n+r.feedback.scores[method][key]/r.inputCount,0)/group.length;
 return {noise,alerts:group.filter(r=>r.feedback.alarm!==null).length,
   fixed:mean("fixed","inside"),adaptive:mean("adaptive","inside"),
   fixedScore:mean("fixed","score"),adaptiveScore:mean("adaptive","score")};
});
const modelResults=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise);
 const mean=key=>group.reduce((n,r)=>n+r.feedback.learned[key]/r.inputCount,0)/group.length;
 return {noise,error:mean("absolute"),coverage:mean("inside"),score:mean("score"),width:mean("width"),
   improved:group.filter(r=>r.feedback.learned.absolute<r.inputTotals.delayed.absolute-1e-8).length,
   worse:group.filter(r=>r.feedback.learned.absolute>r.inputTotals.delayed.absolute+1e-8).length};
});
const switching=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise);
 function describe(method,key){
   const changes=group.map(({feedback:f,issueWeeks})=>{
     let previous=inputs.noise;
     const weeks=[];
     for(const row of f.timeline){
       if(!issueWeeks.includes(row.week))continue;
       if(row[key]!==previous)weeks.push(row.week);
       previous=row[key];
     }
     return weeks;
   });
   const mean=field=>group.reduce((s,r)=>s+r.feedback[method][field]/r.inputCount,0)/group.length;
   return {switches:changes.flat().length,first:changes.map(v=>v[0]??null),
     error:mean("absolute"),coverage:mean("inside"),score:mean("score")};
 }
 return {noise,estimated:describe("learned","noise"),guarded:describe("guarded","guardedNoise")};
});
const temporaryResults=levels.map(noise=>{
 const group=monitor.filter(r=>r.noise===noise).map(r=>r.temporary);
 const phases=["before","during","after"].map((name,i)=>[name,...["fixed","estimated","guarded"].map(k=>
   group.reduce((s,r)=>s+r.phases[i][k].error,0)/group.length)]);
 function response(key){
   return group.map(({decisions})=>{
     const high=decisions.find(r=>r.week>=11&&r[key]>=7);
     const normal=high&&decisions.find(r=>r.week>=19&&r.week>high.week&&r[key]<=3);
     return [high?.week??null,normal?.week??null];
   });
 }
 return {noise,phases,estimated:response("noise"),guarded:response("guardedNoise")};
});
console.log(JSON.stringify({firstBlock,switching,summary,rows,monitor,detection,delayed,inputResults,feedbackResults,modelResults,temporaryResults}));
