"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies,compareRoster,paidStandby,replayDeadline,forecastTrial,jointExchanges}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
function finish(generator){
 let step;
 do{step=generator.next();}while(!step.done);
 return step.value;
}
let changed=false,tradeoff=false;
for(const profiles of ["varied","fixtures"])for(const noise of [3,6]){
 const report=sharedPregnancies({profiles,noise,step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,
   residual:.5,batch:1,scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:4,
   hospital:{capacity:6,backlog:6,other:3,closed:0},blood:{capacity:1,hold:2}});
 const data=compareRoster(report,true);
 const paid=finish(paidStandby(report,data,{credits:16,scanPrice:2,labPrice:1},
   {extra:17,duration:2,limit:3,slotPrice:1,premiums:{0:1,1:1}}));
 const replay=replayDeadline(report,data,paid,{offset:1,choice:0,order:"Alternating forward"});
 const scenario={surge:0,pause:0};
 const trial=finish(forecastTrial(report,replay,scenario,[{person:2,index:1,donor:0,other:1}]));
 const plans=[trial.search.plan,jointExchanges(report,replay,scenario,trial.candidates[trial.selected].moves)];
 const affected=new Set([...trial.reference.rows,...trial.evaluation.rows].map(c=>c.person));
 assert.deepEqual(new Set(trial.differences.map(c=>c.person)),affected);
 for(const {person,metrics} of trial.differences){
   const p=report.people[person],c=replay.cases[person];
   for(const [side,plan] of plans.entries()){
     const reportWeeks=plan.releases[person].map(row=>row.map(w=>w===null||w>c.due?null:w-p.start+p.first));
     for(const batch of [4,5]){
       const study=scannerStudy({...report.schedules[0].results[person].study.inputs,batch,reportWeeks});
       const expected=study.example.revisions.findLast(r=>r.week<=c.gestationalDeadline).metrics;
       assert.deepEqual(metrics.map(m=>m.pairs[batch-4][side?"selected":"access"]),expected.map(m=>m.absolute));
     }
   }
 }
 const run=(cap,rule)=>finish(forecastTrial(report,replay,scenario,trial.requests,[],50000,cap,rule));
 for(const bad of [-1,NaN,Infinity,"0"])assert.throws(()=>run(bad),RangeError);
 assert.equal(trial.constraint.within,null);
 const strict=run(0);
 assert.ok(strict.candidates[strict.selected].eligible);
 assert.equal(strict.candidates[strict.selected].largest.change,0);
 assert.equal(strict.constraint.within,strict.differences.every(c=>c.metrics.every(m=>m.change<=0)));
 const boundary=trial.candidates[trial.selected].largest.change;
 const exact=run(boundary);
 assert.equal(exact.selected,trial.selected);
 assert.equal(exact.constraint.within,trial.constraint.largest.change<=boundary);
 console.log({strict:strict.selected,eligible:strict.constraint.eligible,boundary,evaluationChange:exact.constraint.largest.change,within:exact.constraint.within});
 assert.throws(()=>run(0,"unknown"),RangeError);
 const each=run(boundary,"each");
 const peak=trial.candidates[trial.selected].batchPeak.change;
 const atPeak=run(peak,"each");
 assert.equal(atPeak.selected,trial.selected);
 for(const result of [each,atPeak,exact]){
   const {constraint:c}=result;
   const values=result.differences.flatMap(r=>r.metrics.flatMap(m=>m.pairs.map(p=>p.selected-p.access)));
   assert.equal(c.batchPeak.change,Math.max(0,...values));
   assert.deepEqual(c.breaches.map(b=>b.change),values.filter(v=>v>c.maxIncrease));
   if(c.rule==="each"){
     assert.equal(c.within,c.breaches.length===0);
     assert.ok(result.candidates[result.selected].batchPeak.change<=c.maxIncrease);
     for(const candidate of result.candidates)assert.equal(candidate.eligible,candidate.batchPeak.change<=c.maxIncrease);
   }
 }
 console.log({individualBreaches:exact.constraint.breaches.length,eachSelected:each.selected,peak,peakEvaluation:atPeak.constraint.batchPeak.change});
 const higher=trial.differences.filter(c=>c.metrics.some(m=>m.change>0)).map(c=>c.name);
 changed||=trial.selected!==0;
 tradeoff||=trial.evaluation.worst<trial.reference.worst&&higher.length>0;
 console.log({profiles,noise,selected:trial.selected,access:trial.reference.worst,evaluation:trial.evaluation.worst,higher});
}
assert.ok(changed&&tradeoff);
