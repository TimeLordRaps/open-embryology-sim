"use strict";
const assert=require("node:assert/strict");
const {choose,fifth}=require("../src/allocation_repeat_switch");
const {run}=require("../src/allocation_adaptive_width");
const {source,rows}=require("../fixtures/allocation_repeat_switch.json");
const old=new Set([...require("../fixtures/allocation_cohort_replay.json").manifest,...require("../fixtures/allocation_access_holdout.json").source,...require("../fixtures/allocation_adaptive_width.json").source,...require("../fixtures/allocation_guarded_width.json").fresh.source].flatMap(x=>[x.seed,x.noise]));
assert.deepEqual(source,fifth());
const seeds=source.flatMap(x=>[x.seed,x.noise]);
assert.ok(seeds.every(x=>x&&!old.has(x)));
assert.equal(new Set(seeds).size,2880);
const reading=x=>({noise:1,pair:[[0,0,0],[x,x,x]]});
assert.throws(()=>choose([],0));
for(const c of [5,10]){
 const input=Array.from({length:120},(_,i)=>(i+1)%c?null:reading(2));
 assert.ok(choose(input,c).every(x=>x==="guarded"));
 input[c*2-1]=reading(5);
 const result=choose(input,c);
 assert.ok(result.slice(0,2*c).every(x=>x==="guarded"));
 assert.equal(result[2*c],"adaptive");
}
assert.equal(rows.length,2160);
for(const f of [1,2])for(const method of ["tenth","fifth"]){
 const totals=new Map();
 for(const r of rows.filter(r=>r.factor===f)){
  const m=r[method];
  assert.ok(Number.isInteger(m.switches)&&m.switches>=0&&m.switches<=60);
  for(const field of ["width","covered","wide"])assert.ok(r.guarded[field]<=m[field]+1e-8&&m[field]<=r.adaptive[field]+1e-8);
  const key=r.pattern+r.access;
  const t=totals.get(key)||[0,0,0];
  for(const [i,k] of ["base","guarded","adaptive"].entries())t[i]+=m.interval-r[k].interval;
  totals.set(key,t);
 }
 assert.equal(totals.size,15);
 console.log(f,method,"lower than original, guarded, adaptive",...[0,1,2].map(i=>[...totals.values()].filter(t=>t[i]<-1e-8).length));
}
assert.deepEqual(run(1,true,source,choose).rows,rows.filter(r=>r.cohort===1));
console.log("Pair timing, seed isolation, bounds and first cohort replay passed");
