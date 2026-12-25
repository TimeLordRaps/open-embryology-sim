"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies,compareRoster,paidStandby,replayDeadline,forecastTrial,retestTrial,repeatGapAudit,jointExchanges}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
function finish(generator){
 let step;
 do{step=generator.next();}while(!step.done);
 return step.value;
}
const {jointBatch}=require("../src/joint_cohort");
const draws=[];
for(let block=0;block<100;block++)for(let b=1;b<=5;b++)draws.push(jointBatch(73,b,block));
for(const key of ['seed','noiseSeed'])assert.equal(new Set(draws.map(d=>d[key])).size,500);
assert.deepEqual(jointBatch(73,1),{seed:73,batch:1,noiseSeed:39713});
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
 const robust=finish(forecastTrial(report,replay,scenario,trial.requests,[],50000,null,"mean",true));
 assert.equal(robust.ordinarySelection,trial.selected);
 assert.equal(robust.scenarios.length,7);
 const gaps=robust.candidates.map((c,i)=>Math.max(...robust.scenarios.map(s=>{
   const best=Math.min(...s.values.map(v=>v.worst));
   assert.equal(s.best,best);
   return s.values[i].worst-best;
 })));
 assert.equal(robust.selected,gaps.indexOf(Math.min(...gaps)));
 assert.deepEqual(robust.candidates.map(c=>c.regret),gaps);
 const fresh=finish(retestTrial(report,replay,robust,1));
 if(profiles==="varied"&&noise===3){
   const series=(start,count)=>finish(repeatGapAudit(report,replay,robust,start,count));
   for(const args of [[0,2],[99,2],[1,1],[2,2.5]])assert.throws(()=>series(...args),RangeError);
   assert.throws(()=>finish(repeatGapAudit(report,replay,trial)),RangeError);
   const repeated=series(1,5);
   assert.deepEqual(repeated.rows[0].scenarios,fresh.gapAudit.rows);
   assert.deepEqual(repeated.rows.map(r=>r.block),[1,2,3,4,5]);
   const differences=repeated.rows.map(r=>Math.max(...r.scenarios.map(s=>s.selected.gap))-Math.max(...r.scenarios.map(s=>s.ordinary.gap)));
   assert.deepEqual(differences,repeated.rows.map(r=>r.difference));
   assert.equal(repeated.summary.lower,3);
   assert.equal(repeated.summary.higher,2);
   assert.equal(repeated.summary.median,differences.sort((a,b)=>a-b)[2]);
   assert.ok(Math.abs(repeated.summary.mean-differences.reduce((a,b)=>a+b)/5)<1e-12);
   assert.equal(repeated.influence.length,7);
   for(const [i,entry] of repeated.influence.entries()){
     for(const [j,row] of repeated.rows.entries()){
       const remaining=row.scenarios.filter((_,k)=>k!==i);
       const peak=key=>remaining.reduce((m,s)=>Math.max(m,s[key].worst-s.best),0);
       const direct=row.scenarios[i].selected.worst-row.scenarios[i].ordinary.worst;
       const without=peak("selected")-peak("ordinary");
       assert.deepEqual(entry.blocks[j],{block:row.block,direct,without});
       assert.equal(entry.reversals.includes(row.block),row.difference*without<0);
       assert.equal(entry.toTie.includes(row.block),!!row.difference&&!without);
       assert.equal(entry.fromTie.includes(row.block),!row.difference&&!!without);
     }
   }
   console.log("Five paired blocks",repeated.summary);
 }
 const reversals=r=>r.sensitivity.filter(s=>s.evaluation.worst>s.reference.worst).length;
 const before=structuredClone(trial);
 const run=b=>finish(retestTrial(report,replay,trial,b));
 for(const bad of [0,100,1.5,null])assert.throws(()=>run(bad),RangeError);
 const result=run(1);
 console.log("Comparison",profiles,noise,trial.selected,robust.selected,reversals(result),reversals(fresh),gaps[trial.selected],gaps[robust.selected]);
 const audit=fresh.gapAudit;
 assert.equal(result.gapAudit,null);
 if(robust.selected===trial.selected)assert.deepEqual({...fresh,gapAudit:null},result);
 const scores=r=>[r.evaluation.worst,...r.sensitivity.map(s=>s.evaluation.worst)];
 assert.deepEqual(audit.rows.map(r=>r.ordinary.worst),scores(result));
 assert.deepEqual(audit.rows.map(r=>r.selected.worst),scores(fresh));
 const minima=audit.rows.map(row=>Math.min(...row.scores.map(s=>s.worst)));
 assert.deepEqual(audit.rows.map(r=>r.best),minima);
 for(const [r,gap] of [[fresh,audit.selectedGap],[result,audit.ordinaryGap]]){
   assert.equal(gap,Math.max(...scores(r).map((v,i)=>v-minima[i])));
 }
 console.log("Retest gaps",profiles,noise,audit.ordinaryGap,audit.selectedGap,audit.rows.map(r=>r.difference.toFixed(5)));
 assert.equal(result.selected,trial.selected);
 assert.deepEqual(trial,before);
 if(profiles==="varied"&&noise===3){
   assert.deepEqual(result,run(1));
   assert.notDeepEqual(result.evaluation,run(2).evaluation);
 }
 const plan=jointExchanges(report,replay,scenario,trial.candidates[trial.selected].moves);
 const row=result.evaluation.rows[0],i=row.person;
 const source=report.schedules[0].results[i].study;
 const dates=plan.releases[i].map(v=>v.map(w=>w===null||w>replay.cases[i].due?null:w+report.people[i].first-report.people[i].start));
 const direct=scannerStudy({...source.inputs,reportWeeks:dates,batch:1,block:1});
 assert.equal(direct.inputs.block,1);
 assert.notEqual(direct.seeds.seed,source.seeds.seed);
 assert.notEqual(direct.seeds.noiseSeed,source.seeds.noiseSeed);
 const revision=direct.example.revisions.findLast(r=>r.week<=replay.cases[i].gestationalDeadline);
 assert.deepEqual(row.pairs[0].metrics.map(m=>m.scheduled),revision.metrics.map(m=>m.absolute));
 assert.equal(result.scannerStress.length,35);
 for(const s of result.scannerStress){
   const matched=s.visit?result.sensitivity.find(b=>b.visit===s.visit&&b.persistence===s.persistence):result;
   // This queue releases only first-visit readings for the affected cases.
   assert.ok(Math.abs(s.selected-matched.evaluation.worst)<1e-10);
   assert.ok(Math.abs(s.access-matched.reference.worst)<1e-10);
 }
 assert.equal(result.sensitivity.length,6);
 assert.equal(new Set(result.sensitivity.map(s=>s.visit+"/"+s.persistence)).size,6);
 for(const branch of result.sensitivity){
   assert.ok([1,2].includes(branch.visit)&&[-.8,0,.8].includes(branch.persistence));
   const values=branch.evaluation.rows.find(r=>r.person===i).pairs[0].metrics;
   assert.deepEqual(values.map(m=>m.scheduled),revision.metrics.map(m=>m.growth.find(
     g=>g.after===source.weeks[branch.visit-1]&&g.persistence===branch.persistence).absolute));
   assert.equal(branch.comparison.within,null);
 }
 assert.deepEqual(trial,before);
 console.log(result.sensitivity.map(s=>[s.visit,s.persistence,s.reference.worst.toFixed(4),s.evaluation.worst.toFixed(4)]));
 console.log({profiles,noise,selected:trial.selected,access:result.reference.worst,retest:result.evaluation.worst,peak:result.comparison.batchPeak.change});
}
