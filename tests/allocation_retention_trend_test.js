"use strict";
const assert=require("node:assert/strict");
const {choices,run,sixth}=require("../src/allocation_retention_trend");
const {source,rows}=require("../fixtures/allocation_retention_trend.json");
const old=[require("../fixtures/allocation_cohort_replay.json").manifest,require("../fixtures/allocation_access_holdout.json").source,require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source];
const seeds=a=>a.flatMap(x=>[x.seed,x.noise]);
const used=new Set(seeds(old.flat()));
assert.deepEqual(sixth(),source);
assert.equal(new Set(seeds(source)).size,2880);
assert.ok(seeds(source).every(x=>x&&!used.has(x)));
const pair=x=>({noise:1,pair:[[0,0,0],[x,x,x]]});
const input=Array.from({length:120},(_,i)=>(i+1)%10?null:pair(i<29?1:3));
const policy=choices(input,10,false);
assert.ok(policy.slice(0,40).every(p=>p.window==="week"));
assert.equal(policy[40].window,"spread");
assert.equal(policy[60].window,"week");
const gap=choices(input.map((x,i)=>i>=60&&i<80?null:x),10,true);
assert.ok(gap.slice(60,90).every(p=>p.window==="week"));
assert.deepEqual(policy.slice(0,40),choices(input.map((x,i)=>i>=39?pair(0):x),10,false).slice(0,40));
assert.equal(rows.length,2592);
assert.equal(new Set(rows.map(r=>[r.cohort,r.pattern,r.direction,r.every,r.outage,r.j,r.start].join("/"))).size,2592);
for(const r of rows){
 if(r.spaced===0)assert.deepEqual(r.trend,r.week);
 if(r.spaced===20)assert.deepEqual(r.trend,r.spread);
 for(const k of ["week","spread","trend"])assert.ok(r[k].interval>=r[k].width-1e-8&&r[k].covered>=r.base.covered&&r[k].covered<=20);
}
for(const d of ["rise","fall"]){
 const totals=new Map();
 for(const r of rows.filter(x=>x.direction===d)){
  const key=[r.pattern,r.every,r.outage].join("/");
  const t=totals.get(key)||{base:0,week:0,spread:0,trend:0};
  for(const k in t)t[k]+=r[k].interval;
  totals.set(key,t);
 }
 assert.equal(totals.size,12);
 const list=[...totals.values()];
 for(const [a,b] of [["week","spread"],["trend","week"],["trend","spread"],["trend","base"]]){
  const diff=list.map(t=>(t[a]-t[b])/2160);
  console.log(d,a,b,diff.filter(v=>v<0).length,diff.reduce((s,x)=>s+x,0)/12);
 }
}
assert.deepEqual(run(1).rows,rows.filter(x=>x.cohort===1));
console.log("Seed isolation, selection boundaries, outage and first cohort replay passed");
