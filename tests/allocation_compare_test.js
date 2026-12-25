"use strict";
const assert=require("node:assert/strict");
const {compare}=require("../src/allocation_compare");
const {setup}=require("../src/cohort_calibration");
const {calibrateIntervals,replayDeadline}=require("../src/shared_pregnancies");
const {rows,summary,scenario,scanLag,labLag}=compare();
assert.equal(rows.length,260);
assert.equal(new Set(rows.map(r=>r.choice+" "+r.order)).size,260);
assert.equal(rows[0].order,"Grouped forward");
assert.equal(rows[0].both,3);
assert.equal(summary.maximum,7);
assert.equal(summary.preservingMaximum,4);
for(const r of rows){
 assert.equal(r.plan.total,15);
 assert.equal(r.both,r.cases.filter(c=>c.bloodWeek!==null&&c.bloodWeek<=c.due&&c.weeks.some(w=>w!==null)).length);
 assert.equal(r.preserves,r.cases.every((c,i)=>{
   const b=rows[0].cases[i];
   assert.equal(c.name,b.name);
   return (!b.blood||c.blood)&&b.weeks.every((w,j)=>w===null||c.weeks[j]!==null)
     &&b.metrics.every((m,j)=>c.metrics[j].width<=m.width+1e-9);
 }));
}
const {report,data,paid,schedule}=setup();
const best=rows[summary.leaders[0]];
const replay=replayDeadline(report,data,paid,{...schedule,choice:best.choice,order:best.order,scanLag,labLag});
const steps=calibrateIntervals(report,replay,{scenario,selected:0,candidates:[{moves:[]}]},11,7,0,82,2);
let step;
do{step=steps.next();}while(!step.done);
assert.deepEqual(step.value.metrics.map(m=>m.adjustedWidth+2*(m.buffered.extra-m.extra)).map(w=>w.toFixed(8)),
 best.cases[7].metrics.map(m=>m.width.toFixed(8)));
console.log(summary,summary.preservingLeaders.map(i=>[rows[i].choice,rows[i].order]),best.choice,best.order,best.changes);
