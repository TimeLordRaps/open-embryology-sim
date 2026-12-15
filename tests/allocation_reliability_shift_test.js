"use strict";
const assert=require("node:assert/strict");
const {decisions,run}=require("../src/allocation_reliability_shift");
const {choose}=require("../src/allocation_repeat_switch");
const prior=require("../fixtures/allocation_repeat_switch.json").rows;
const rows=require("../fixtures/allocation_reliability_shift.json");
assert.equal(rows.length,5184);
const pair=x=>({noise:1,pair:[[0,0,0],[x,x,x]]});
// An isolated proposal must clear when the next completed pair disagrees.
const pulse=Array.from({length:120},(_,i)=>pair(({10:3,20:4,25:4})[i+1]??0));
const check=decisions(pulse,5,false);
assert.equal(check[10].recent,"adaptive");
assert.equal(check[15].recent,"guarded");
assert.ok(check.slice(0,25).every(x=>x.confirmed==="guarded"));
assert.equal(check[25].confirmed,"adaptive");
assert.equal(check[50].confirmed,"guarded");
// A pending proposal on day 60 cannot advance during a repeat outage.
const gap=decisions(Array.from({length:120},(_,i)=>pair(i===59?6:0)),10,true);
assert.equal(gap[60].recent,"adaptive");
assert.ok(gap.slice(60,90).every(x=>x.confirmed==="guarded"));
assert.equal(gap[90].confirmed,"adaptive");
assert.equal(check[10].confirmHigh,"guarded");
assert.equal(check[10].confirmLow,"adaptive");
assert.equal(check[15].confirmLow,"adaptive");
assert.equal(check[25].confirmHigh,"adaptive");
const down=check.findIndex((r,i)=>i>25&&r.recent==="guarded");
assert.ok(down>25);
assert.equal(check[down].confirmHigh,"guarded");
assert.equal(check[down].confirmLow,"adaptive");
assert.equal(check[down+5].confirmLow,"guarded");
assert.ok(gap.slice(60,90).every(r=>r.confirmHigh==="guarded"&&r.confirmLow==="adaptive"));
assert.equal(gap[90].confirmHigh,"adaptive");
for(const r of rows){
 assert.ok(r.confirmHigh.selected<=r.recent.selected&&r.recent.selected<=r.confirmLow.selected);
 assert.ok(r.confirmHigh.selected<=r.confirmed.selected&&r.confirmed.selected<=r.confirmLow.selected);
}
const sample=Array.from({length:120},(_,i)=>pair(i<60?0:3));
for(const every of [5,10]){
 const a=decisions(sample,every,false);
 assert.deepEqual(a.map(r=>r.all),choose(sample,every));
 const missing=sample.map((r,i)=>i>=60&&i<80?null:r);
 const b=decisions(missing,every,true);
 assert.deepEqual(a.slice(0,60),b.slice(0,60));
 assert.equal(b.filter(r=>r.available).length,100/every);
 assert.equal(b[79+2*every].recent,"guarded");
 assert.equal(b[80+2*every].recent,"adaptive");
}
for(const r of rows){
 assert.equal(r.available,r.outage&&r.start===60?0:20/r.every);
 if(r.start!==0)continue;
 const phase=rows.filter(x=>x.cohort===r.cohort&&x.pattern===r.pattern&&x.j===r.j&&x.direction===r.direction&&x.every===r.every&&x.outage===r.outage&&x.start<60);
 const ref=prior.find(x=>x.cohort===r.cohort&&x.pattern===r.pattern&&x.j===r.j&&x.factor===(r.direction==="rise"?1:2)&&x.access==="standard"&&x.phase===0);
 for(const k of ["base","all"])for(const f of ["covered","interval","width"]){
   const expected=ref[k==="base"?k:r.every===5?"fifth":"tenth"][f];
   assert.ok(Math.abs(phase.reduce((s,x)=>s+x[k][f],0)-expected)<1e-7);
 }
}
assert.deepEqual(run(1),rows.filter(r=>r.cohort===1));
console.log("Timing, unavailable pairs, prior first-half scores and first cohort replay passed");
