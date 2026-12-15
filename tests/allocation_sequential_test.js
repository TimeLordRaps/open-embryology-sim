"use strict";
const assert=require("node:assert/strict");
const {prepare,replay}=require("../src/allocation_sequential");
const {ensemble}=require("../src/allocation_ensemble");
const {setup}=require("../src/cohort_calibration");
const columns=[[[1,-1]],[[2,-2]],[[3,-3]]];
const model=prepare(columns,columns.map((_,week)=>({week,metrics:[{mean:0}]})),1);
const errors=[[[0,0]],[[0,0]],[[0,0]]];
const before=replay(model,columns,errors)[0];
assert.equal(before[0].fixed,before[0].updated);
assert.equal(before[1].example.prediction,1);
assert.ok(Math.abs(before[2].example.prediction-2.5)<1e-12);
const later=structuredClone(columns);
later[1][0][0]=100;
later[2][0][0]=-500;
const changed=replay(model,later,errors)[0];
assert.deepEqual(changed[0],before[0]);
assert.equal(changed[1].example.prediction,before[1].example.prediction);
assert.equal(changed[1].flags,1);
assert.notEqual(changed[2].example.prediction,before[2].example.prediction);
const {report}=setup();
const summary={};
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),4096);
 const settings=[...f.bands.stresses,...f.bands.interactions.pairs,...f.bands.interactions.excluded];
 for(const s of [settings[0],...f.bands.grid.switches]){
   const total=summary[s.id]??={flags:0,n:0,improved:0,worse:0,afterChange:0,improvedAfter:0};
   for(const [j,rows] of s.updates.entries()){
     assert.equal(rows[0].fixed,rows[0].updated);
     if(s.after){
       const first=settings.find(o=>o.id===s.before).updates[j];
       assert.deepEqual(rows[0],first[0]);
       assert.equal(rows[1].example.prediction,first[1].example.prediction);
     }
     for(const [k,row] of rows.entries()){
       total.flags+=row.flags;
       total.n+=f.count;
       if(k===0)continue;
       if(row.updated<row.fixed)total.improved++;
       else total.worse++;
       if(k>=2){total.afterChange++;if(row.updated<row.fixed)total.improvedAfter++;}
     }
   }
 }
}
console.table(summary);
