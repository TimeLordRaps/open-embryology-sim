"use strict";
const assert=require("node:assert/strict");
const {run,choices}=require("../src/allocation_retention_trend");
const {manifests}=require("../src/allocation_recovery_reset");
const {aggregate}=require("../src/allocation_retention_replication");
const pair=x=>({noise:1,pair:[[0,0,0],[x,x,x]]});
const input=Array.from({length:120},(_,i)=>(i+1)%10?null:pair(i===29||i===89?4:2));
const policy=choices(input,10,false);
assert.ok(policy.slice(0,20).every(r=>!r.reset));
assert.ok(policy.slice(20,30).every(r=>r.reset));
assert.ok(policy.slice(30,50).every(r=>!r.reset));
assert.ok(policy.slice(50,90).every(r=>r.reset));
assert.equal(policy[90].reset,false);
const missing=input.map((v,i)=>i>=60&&i<80?null:v);
const gap=choices(missing,10,true);
assert.deepEqual(gap,choices(input,10,true));
// Day 70 (row 69) is the first booking inside the day 61-80 outage. Its decision is made
// from earlier readings only, so it matches; only whether that reading was taken differs.
const decision=({completed,...r})=>r;
assert.deepEqual(gap.slice(0,70).map(decision),policy.slice(0,70).map(decision));
assert.deepEqual(gap.slice(0,69),policy.slice(0,69));
assert.equal(policy[69].completed,true);
assert.equal(gap[69].completed,false);
assert.ok(gap.slice(60,90).every(x=>x.reset));
assert.equal(gap[90].reset,false);
assert.notDeepEqual(gap,policy);
assert.deepEqual(choices(input.map((v,i)=>i>=29?pair(8):v),10,false).slice(0,30),policy.slice(0,30));
console.log("Threshold equality, no current-pair access, outage and reversible reset passed");
const data=require("../src/allocation_recovery_reset.json");
const prior=require("../src/allocation_retention_replication.json");
assert.deepEqual(data.slice(0,8).map(p=>({...p,groups:p.groups.map(({reset,...g})=>g)})),prior);
assert.deepEqual(data.slice(8).map(({groups,...p})=>p),manifests());
const old=[require("../src/allocation_cohort_replay.json").manifest,require("../src/allocation_access_holdout.json").source,require("../src/allocation_adaptive_width.json").source,require("../src/allocation_guarded_width.json").fresh.source,require("../src/allocation_repeat_switch.json").source,require("../src/allocation_retention_trend.json").source,...prior.map(p=>p.source)];
const used=new Set(old.flat().flatMap(x=>[x.seed,x.noise]));
for(const p of data){
 assert.equal(p.source.length,1440);
 if(p.id>=15)for(const m of p.source)for(const v of [m.seed,m.noise]){
   assert.ok(v&&!used.has(v));used.add(v);
 }
 const keys=new Set();
 for(const g of p.groups){
   keys.add([g.direction,g.pattern,g.every,g.outage].join("/"));
   const {reset,base,trend,n}=g;
   assert.equal(n,2160);
   assert.ok(reset.reverted>=0&&reset.reverted<=n);
   for(const k of ["width","covered"])assert.ok(base[k]<=reset[k]+1e-8&&reset[k]<=trend[k]+1e-8);
   assert.ok(reset.interval>=reset.width-1e-8);
 }
 assert.equal(keys.size,24);
}
for(const sets of [data.slice(8),data.slice(0,8)])for(const d of ["rise","fall"]){
 const avg=(p,k)=>p.groups.filter(g=>g.direction===d).reduce((s,g)=>s+g[k].interval,0)/25920;
 const values=k=>sets.map(p=>avg(p,k));
 console.log(sets.length,d,...["base","trend","reset"].map(k=>(values(k).reduce((s,v)=>s+v)/sets.length).toFixed(4)),...["trend","base"].map(k=>sets.filter(p=>avg(p,"reset")<avg(p,k)).length));
}
assert.deepEqual(aggregate(run(12,data[8].source,true).rows,true),data[8].groups);
console.log("Prior replay, disjoint fresh seeds, paired bounds and set 15 replay passed");
