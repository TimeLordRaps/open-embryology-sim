"use strict";
const assert=require("node:assert/strict");
const {booking,sources,study}=require("../src/allocation_repeat_budget");
const {choices}=require("../src/allocation_retention_trend");
const data=require("../fixtures/allocation_repeat_budget.json");
assert.deepEqual(data.map(({id,source})=>({id,source})),sources());
const old=[require("../fixtures/allocation_cohort_replay.json").manifest,require("../fixtures/allocation_access_holdout.json").source,require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source,require("../fixtures/allocation_retention_trend.json").source,...require("../fixtures/allocation_recovery_reset.json").map(p=>p.source)];
const used=new Set(old.flat().flatMap(x=>[x.seed,x.noise]));
const pair=x=>({noise:1,pair:[[0,0,0],[x,x,x]]});
const a=Array.from({length:120},(_,i)=>pair(i===29?4:1));
const responsive=list=>choices(list,10,false,booking(10,"responsive"));
assert.deepEqual(responsive(a).slice(0,30),responsive(a.map(()=>pair(1))).slice(0,30));
assert.ok(responsive(a)[30].completed);
assert.ok(!responsive(a)[39].completed);
assert.deepEqual(choices(a,10,false),choices(a,10,false,booking(10,"end")));
assert.throws(()=>booking(7,"end"));
for(const p of data){
 for(const m of p.source)for(const v of [m.seed,m.noise]){
   assert.ok(v&&!used.has(v));used.add(v);
 }
 assert.equal(p.rows.length,864);
 const unique=new Set(),schedules=new Map();
 for(const r of p.rows){
   const key=[r.cohort,r.direction,r.every,r.outage,r.mode].join("/");
   unique.add(key+"/"+r.j);
   if(schedules.has(key))assert.deepEqual(schedules.get(key),r.days);
   schedules.set(key,r.days);
   for(let i=0;i<120;i+=r.every){
     assert.equal(r.days.filter(d=>d>i&&d<=i+r.every).length,r.outage&&i>=60&&i<80?0:1);
   }
   assert.equal(r.wait,r.days.filter(d=>d>r.cut)[1]-r.cut);
   assert.ok(r.covered<=60&&r.covered>=0&&r.width>0&&r.interval>=r.width-1e-8);
 }
 assert.equal(unique.size,864);
 assert.equal(new Set(p.rows.map(r=>r.cut)).size,12);
}
for(const direction of ["fall","rise"])for(const outage of [false,true])for(const every of [10,5]){
 const list=data.flatMap(p=>p.rows).filter(r=>r.direction===direction&&r.outage===outage&&r.every===every);
 console.log(direction,outage,every,...["end","middle","responsive"].map(mode=>{
   const rows=list.filter(r=>r.mode===mode);
   return ["wait","interval"].map(f=>(rows.reduce((s,r)=>s+r[f],0)/rows.length/(f==="interval"?60:1)).toFixed(3)).join("/");
 }));
}
assert.deepEqual(study(data[0],1).rows,data[0].rows.filter(r=>r.cohort===1));
console.log("Matched capacity, no lookahead, seed separation and first cohort replay passed");
