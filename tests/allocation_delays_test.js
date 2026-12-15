"use strict";
const assert=require("node:assert/strict");
const {prepare,replay,schedule,delayed}=require("../src/allocation_sequential");
const columns=[1,2,3,4].map(n=>[[n,-n]]);
const weeks=[24,28,32,36];
const model=prepare(columns,weeks.map(week=>({week,metrics:[{mean:0}]})),1);
const errors=weeks.map(()=>[[0,0]]);
const run=(dates,obs=errors)=>delayed(model,schedule(model,dates),columns,obs)[0];
const original=replay(model,columns,errors)[0];
const immediate=run(weeks);
for(const [k,r] of immediate.entries()){
 assert.ok(Math.abs(r.updated-original[k].updated)<1e-12);
 assert.equal(r.flags,original[k].flags);
}
const late=run([28,32,36,40]);
assert.deepEqual(late.map(r=>r.used),[[],[],[24],[24,28]]);
const reorder=run([33,28,32,36]);
assert.deepEqual(reorder.map(r=>r.used),[[],[],[28],[28,32,24]]);
assert.ok(Math.abs(reorder[2].example.prediction-2.4)<1e-12);
assert.ok(Math.abs(reorder[3].example.prediction-immediate[3].example.prediction)<1e-12);
const altered=structuredClone(errors);
altered[0][0][0]=100;
const changed=run([33,28,32,36],altered);
for(let i=0;i<3;i++)assert.equal(changed[i].example.prediction,reorder[i].example.prediction);
assert.notEqual(changed[3].example.prediction,reorder[3].example.prediction);
const missing=run([null,28,32,36]);
assert.deepEqual(missing,run([null,28,32,36],altered));
assert.equal(missing[0].flags,null);
assert.equal(missing[0].example.observation,null);
assert.deepEqual(run(weeks.map(()=>null)).map(r=>r.updated),[1,2,3,4]);
assert.throws(()=>run([23,28,32,36]),RangeError);
assert.throws(()=>run([24,28]),RangeError);
console.log("Immediate parity, same-week exclusion, reordered arrivals, missing reports and future exclusion passed");
const {report}=require("../src/cohort_calibration").setup();
const {ensemble}=require("../src/allocation_ensemble");
const sums=[0,0,0,0,0];
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),1024,4);
 const base=f.bands.stresses[0];
 const r=base.updates[0][1];
 const {delayed,missing,reordered}=base.followups;
 assert.equal(delayed[0][1].updated,r.fixed);
 [r.fixed,r.updated,delayed[0][1].updated,missing[0][1].updated,reordered[0][1].updated].forEach((x,i)=>sums[i]+=x);
}
console.log("Second projected head circumference, mean absolute errors in millimetres",sums.map(x=>x/report.people.length));
