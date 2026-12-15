"use strict";
const assert=require("node:assert/strict");
const {timing,run}=require("../src/allocation_switch_timing");
const rows=require("../fixtures/allocation_switch_timing.json");
const prior=require("../fixtures/allocation_reliability_shift.json");
const seq=days=>Array.from({length:120},(_,i)=>({all:days(i+1)?"adaptive":"guarded"}));
const score=f=>timing(seq(f),"all","adaptive");
assert.deepEqual(score(()=>false),{initial:false,delay:null,away:60,exits:0});
assert.deepEqual(score(()=>true),{initial:true,delay:null,away:0,exits:0});
assert.deepEqual(score(d=>d===120),{initial:false,delay:59,away:59,exits:0});
assert.deepEqual(score(d=>d===71||d>=81),{initial:false,delay:10,away:19,exits:1});
assert.deepEqual(score(d=>d===61),{initial:true,delay:null,away:59,exits:1});
assert.equal(rows.length,480);
assert.equal(new Set(rows.map(r=>[r.cohort,r.direction,r.outage,r.every,r.key].join("/"))).size,480);
for(const r of rows){
 assert.notEqual(r.control.initial,r.initial);
 for(const x of [r,r.control])if(x.delay!==null){
   assert.equal(x.delay%r.every,0);
   assert.ok(x.delay>=(r.outage?20:0)+r.every&&x.delay<=x.away);
 }
 const selected=prior.filter(x=>x.start>=60&&x.j===0&&x.pattern==="even"&&x.direction===r.direction&&x.every===r.every&&x.outage===r.outage&&x.cohort===r.cohort).reduce((s,x)=>s+x[r.key].selected,0);
 assert.equal(r.away,r.direction==="rise"?60-selected:selected);
}
assert.deepEqual(run(1),rows.filter(r=>r.cohort===1));
console.log("Timing boundaries, reversals, outage, all 480 selection totals and first cohort replay passed");
