"use strict";
const assert=require("node:assert/strict");
const {report}=require("../src/cohort_calibration").setup();
const study=report.schedules[0].results[0].study,person=report.people[0];
const revision=require("../src/scanner_cohort").scannerStudy({...study.inputs,reportWeeks:undefined}).example.revisions.at(-1);
const readings=revision.visible;
const {lateReports}=require("../src/allocation_forecasts");
const {createReplay}=require("../src/allocation_rolling");
const run=createReplay(study,readings);
const late=dates=>lateReports(study,person,dates,7,readings);
const original=late([0,0,0,4,4,4]);
const queue=original.visits.map(v=>[v.week,v.week+4,v.week+1]);
const standard=require("../src/allocation_ensemble").ensemble(study.inputs,study.weeks,revision,1024,0,queue);
const actual=run(original,queue);
for(const [k,v] of actual.visits.entries())for(const [j,m] of v.metrics.entries()){
 const reference=standard.bands.stresses[0].followups.queued[j][k];
 assert.equal(m.both,reference.updated);
 assert.equal(m.both,m.followOnly);
 assert.equal(m.prediction,reference.example.prediction);
 assert.deepEqual(m.used,reference.used);
}
const delayed=late([6,8,10,15,17,19]);
const mixed=run(delayed,queue);
assert.deepEqual(mixed,run(delayed,queue));
const held=run(delayed,queue.map(()=>[45,45,45]));
for(const [k,v] of mixed.visits.entries()){
 assert.deepEqual(v.ids,delayed.visits[k].used);
 for(const [j,m] of v.metrics.entries()){
   const before=held.visits[k].metrics[j];
   assert.equal(before.both,m.lateOnly);
   assert.equal(before.followOnly,m.frozen);
   if(k===0||k===1&&j===1)assert.equal(m.both,m.lateOnly);
 }
}
assert.deepEqual(mixed.visits.at(-1).metrics.map(m=>m.both),actual.visits.at(-1).metrics.map(m=>m.both));
assert.ok(mixed.visits.some(v=>v.metrics.some(m=>m.both!==m.lateOnly&&m.both!==m.followOnly)));
assert.throws(()=>run(delayed,[[1,1,1]]),RangeError);
console.log(mixed.visits.map(v=>[v.week,v.metrics[0]]));
const {compareQueues}=require("../src/allocation_rolling");
const fixture=(dates,balance)=>({balance,initial:[delayed.initial],cases:[dates.map(row=>row.map(gestationalRelease=>({gestationalRelease})))]});
const slow=queue.map(row=>row.map(w=>w+6));
const direct=createReplay(study,readings)(delayed,slow);
const expected=Math.max(...direct.visits.flatMap((v,k)=>v.metrics.map((m,j)=>m.both-mixed.visits[k].metrics[j].both)));
for(const reverse of [false,true]){
 const a=fixture(queue,false),b=fixture(slow,true);
 const observed={outcomes:[{queueKey:"test",latePaths:[0]}],queues:{test:reverse?b:a},alternateQueues:{test:reverse?a:b},
   latePaths:[{...delayed,rolling:reverse?direct:mixed}]};
 const c={queues:{test:b}};
 compareQueues(observed,[c],new Map([[0,createReplay(study,readings)]]));
 const r=observed.rollingSchedules;
 assert.deepEqual(r.runs[c.rollingIndices.test[0]],direct);
 assert.deepEqual(r.runs[r.original.test[0]],mixed);
 assert.equal(r.fullAudit.maximum,expected);
 assert.deepEqual(c.rollingAudit,r.fullAudit);
 assert.equal(r.runs.length,2);
 const bad=fixture(queue,false);
 bad.initial=[[0,0,0,4,4,4]];
 assert.throws(()=>compareQueues(observed,[{queues:{test:bad}}],new Map([[0,run]])),/Original releases/);
}
console.log("Independent replay, both queue orientations, cache reuse and original release mismatch passed");
const bands=standard.bands;
const checks=[...bands.stresses,...bands.interactions.pairs,...bands.interactions.excluded,...bands.grid.switches];
assert.equal(checks.length,22);
assert.deepEqual(Object.keys(actual.scenarios),checks.map(c=>c.id));
for(const c of checks){
 const rows=actual.scenarios[c.id];
 for(const [k,v] of rows.entries())for(const [j,m] of v.metrics.entries()){
   const ref=c.followups.queued[j][k];
   assert.equal(m.both,ref.updated);
   assert.equal(m.prediction,ref.example.prediction);
   assert.deepEqual(m.used,ref.used);
   assert.equal(mixed.scenarios[c.id][k].metrics[j].lateOnly,held.scenarios[c.id][k].metrics[j].both);
 }
 if(c.after)assert.deepEqual(rows[0],actual.scenarios[c.before][0]);
}
console.log("22 growth settings matched on-time ensemble forecasts, including four switch boundaries");
