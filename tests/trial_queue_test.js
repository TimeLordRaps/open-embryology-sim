"use strict";
const assert=require("node:assert/strict");
const {intervalTradeoff,calibrateIntervals,sharedPregnancies,compareRoster,paidStandby,replayDeadline,forecastTrial,retestTrial,jointExchanges}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
function finish(generator){
 let step;
 do{step=generator.next();}while(!step.done);
 return step.value;
}
const profiles="varied",noise=3;
 const report=sharedPregnancies({profiles,noise,step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,
   residual:.5,batch:1,scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:4,
   hospital:{capacity:6,backlog:6,other:3,closed:0},blood:{capacity:1,hold:2}});
 const data=compareRoster(report,true);
 const paid=finish(paidStandby(report,data,{credits:16,scanPrice:2,labPrice:1},
   {extra:17,duration:2,limit:3,slotPrice:1,premiums:{0:1,1:1}}));

const replay=replayDeadline(report,data,paid,{offset:3,choice:0,order:"Grouped forward"});
const scenario={surge:0,pause:null};
const trial=finish(forecastTrial(report,replay,scenario,[{person:0,index:3,donor:1,other:0}]));
assert.equal(trial.candidates.length,18);
const result=finish(retestTrial(report,replay,trial));
const rows=result.scannerStress.filter(s=>!s.visit);
assert.equal(new Set(rows.map(s=>s.selected)).size,1);
const target=s=>s.cases.find(c=>c.person===0);
assert.deepEqual(target(rows[0]).selectedVisits,[3,1]);
assert.ok(new Set(rows.map(s=>target(s).metrics[0].selected)).size>1);
const plan=jointExchanges(report,replay,scenario,trial.candidates[trial.selected].moves);
const person=report.people[0],due=replay.cases[0].due;
const dates=plan.releases[0].map(row=>row.map(w=>w===null||w>due?null:w+person.first-person.start));
const inputs=report.schedules[0].results[0].study.inputs;
const expected=rows.map(()=>0),covered=rows.map(()=>0);
for(let batch=1;batch<=5;batch++){
 const study=scannerStudy({...inputs,reportWeeks:dates,block:1,batch});
 const revision=study.example.revisions.findLast(r=>r.week<=replay.cases[0].gestationalDeadline);
 for(const [i,s] of rows.entries()){
   const direct=revision.metrics[0].stress.find(v=>v.correlation===s.correlation);
   expected[i]+=direct.absolute/5;
   covered[i]+=direct.covered;
 }
}
for(const [i,s] of rows.entries())assert.ok(Math.abs(expected[i]-target(s).metrics[0].selected)<1e-10);
assert.deepEqual(rows.map(s=>target(s).metrics[0].interval.selected.covered),covered);
console.log(rows.map(s=>{
 const m=target(s).metrics[0],x=m.interval;
 return [s.correlation,m.selected,x.paths,x.original.covered,x.selected.covered,x.original.width,x.selected.width];
}));

for(const args of [[79,1],[100,1],[82,99],[82,0],[82,1.5]])
 assert.throws(()=>finish(calibrateIntervals(report,replay,trial,1,0,0,...args)),RangeError);
const cal=finish(calibrateIntervals(report,replay,trial,1,0,0,82,5));
assert.deepEqual(cal.evaluationBlocks,[2,3,4,5,6]);
for(const m of cal.metrics){
 assert.deepEqual(m.buffered.blocks.map(b=>b.block),cal.evaluationBlocks);
 assert.deepEqual(m.buffered.blocks[0].rows.map(r=>r.shared),m.evaluation.map(r=>r.shared));
 for(const b of m.buffered.blocks)for(const r of b.rows){
   assert.equal(r.buffered.width,m.width+2*m.buffered.extra);
   assert.ok(r.buffered.covered>=r.shared.covered);
 }
 console.log(m.metric,...["shared","buffered"].map(k=>[m.buffered.blocks[0].rows[0][k].width,...m.buffered.blocks.map(b=>Math.min(...b.rows.map(r=>r[k].covered)))]));
}
assert.equal(cal.evaluationBlock,2);
assert.ok(cal.metrics[0].extra>0);
for(const m of cal.metrics){
 assert.equal(m.extra,Math.max(...m.fit.map(r=>r.extra)));
 assert.equal(m.adjustedWidth,m.width+2*m.extra);
 assert.ok(m.evaluation.every(r=>r.adjusted>=r.original&&r.paths===10000));
}
const wrap=finish(calibrateIntervals(report,replay,trial,99,0,0,80,2));
assert.deepEqual(wrap.evaluationBlocks,[1,2]);
for(const m of wrap.metrics){
 assert.equal(m.extra,m.buffered.extra);
 for(const b of m.buffered.blocks)for(const r of b.rows)assert.deepEqual(r.shared,r.buffered);
}
const narrower=finish(calibrateIntervals(report,replay,trial,1,0,0,81,5));
for(const [i,m] of narrower.metrics.entries()){
 assert.ok(m.buffered.extra<=cal.metrics[i].buffered.extra);
 assert.deepEqual(m.evaluation,cal.metrics[i].evaluation);
 console.log("81%",m.metric,m.width+2*m.buffered.extra,Math.min(...m.buffered.blocks.flatMap(b=>b.rows.map(r=>r.buffered.covered))));
}
if(process.argv.includes("--holdout")){
 for(const prior of [narrower,cal]){
   const extended=finish(calibrateIntervals(report,replay,trial,1,0,0,prior.fitPercent,10));
   for(const [i,m] of extended.metrics.entries()){
     assert.deepEqual(m.buffered.blocks.slice(0,5),prior.metrics[i].buffered.blocks);
     const rows=m.buffered.blocks.slice(5).flatMap(b=>b.rows);
     assert.equal(rows.length,25);
     console.log("Blocks 7-11",prior.fitPercent,m.metric, ...["shared","buffered"].map(k=>({
       minimum:Math.min(...rows.map(r=>r[k].covered/r.paths)),
       below:rows.filter(r=>5*r[k].covered<4*r.paths).length
     })));
   }
 }
}
const independent=finish(retestTrial(report,replay,trial,cal.evaluationBlock));
for(const [i,m] of cal.metrics.entries()){
 assert.deepEqual(m.evaluation.map(r=>r.original),independent.scannerStress.filter(s=>!s.visit).map(s=>target(s).metrics[i].interval.selected.covered));
}
assert.throws(()=>finish(calibrateIntervals(report,replay,trial,1,0,7)),RangeError);
console.log(cal.metrics[0].comparison);

assert.deepEqual(intervalTradeoff([0,1,2,3],4,1),{covered:2,width:6,meanMiss:.75,score:13.5});
for(const bad of [[],[NaN],[-1]])assert.throws(()=>intervalTradeoff(bad,1,0),RangeError);
for(const m of cal.metrics)for(const r of m.evaluation){
 assert.equal(r.individual.length,5);
 for(const [i,x] of r.individual.entries()){
   assert.equal(x.fitCorrelation,m.fit[i].correlation);
   assert.equal(x.width,m.width+2*m.fit[i].extra);
   assert.ok(x.covered>=r.original&&x.covered<=r.adjusted);
   assert.ok(x.meanMiss<=r.initial.meanMiss&&x.meanMiss>=r.shared.meanMiss);
   assert.equal(x.score,x.width+10*x.meanMiss);
 }
}
console.log(cal.metrics[0].evaluation.map((r,i)=>[r.correlation,r.individual[i].covered,r.shared.score,r.individual[i].score]));

for(const m of cal.metrics){
 const candidates=m.unknown.candidates;
 const minima=m.fit.map((_,j)=>Math.min(...candidates.map(c=>c.scores[j])));
 const gaps=candidates.map(c=>Math.max(...c.scores.map((x,j)=>x-minima[j])));
 assert.equal(m.unknown.extra,candidates[gaps.indexOf(Math.min(...gaps))].extra);
 for(const r of m.evaluation){
   const fit=[r.initial,...r.individual].find(v=>v.width===m.width+2*m.unknown.extra);
   assert.equal(r.unknown.covered,fit.covered);
   assert.equal(r.unknown.score,fit.score);
 }
 for(const c of m.comparison){
   assert.deepEqual(c.belowTarget,m.evaluation.filter(r=>r[c.method].covered/r.paths<.8).map(r=>r.correlation));
   assert.equal(c.worstGap,Math.max(...m.evaluation.map(r=>r[c.method].score-Math.min(r.initial.score,...r.individual.map(x=>x.score)))));
 }
}
