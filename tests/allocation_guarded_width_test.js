"use strict";
const assert=require("node:assert/strict");
const {adaptive,run}=require("../src/allocation_adaptive_width");
const {fourth}=require("../src/allocation_guarded_width");
const {fresh,replay}=require("../fixtures/allocation_guarded_width.json");
const third=require("../fixtures/allocation_adaptive_width.json");
const old=new Set([...require("../fixtures/allocation_cohort_replay.json").manifest,...require("../fixtures/allocation_access_holdout.json").source,...third.source].flatMap(x=>[x.seed,x.noise]));
assert.deepEqual(fresh.source,fourth());
const seeds=fresh.source.flatMap(x=>[x.seed,x.noise]);
assert.ok(seeds.every(x=>x&&!old.has(x)));
assert.equal(new Set(seeds).size,2880);
assert.deepEqual(replay.map(({guarded,widened,...r})=>r),third.rows);
const models=Array.from({length:5},()=>({mean:0,variance:4}));
function sample(y){
 return adaptive(Array.from({length:6},(_,i)=>({models,noise:2,release:i===0?3:null,read:()=>{if(i)throw Error("Unavailable");return y;}})));
}
assert.deepEqual(sample(6).slice(0,3),sample(0).slice(0,3));
assert.equal(sample(6)[3].guardedK,Math.sqrt((38-1.5*Math.sqrt(8))/31));
assert.equal(sample(4)[3].guardedK,1);
assert.ok(sample(4)[3].k>1);
assert.equal(sample(100)[3].guardedK,1.5);
for(const rows of [replay,fresh.rows]){
 assert.equal(rows.length,2160);
 for(const r of rows){
   assert.ok(r.widened>=0&&r.widened<=60);
   for(const k of ["covered","wide","width"])assert.ok(r.base[k]<=r.guarded[k]+1e-8&&r.guarded[k]<=r.adaptive[k]+1e-8);
   if(!r.widened)assert.deepEqual(r.base,r.guarded);
 }
 for(const f of [1,2]){
   const totals=new Map();
   for(const r of rows.filter(r=>r.factor===f)){
     const k=r.pattern+r.access;
     const t=totals.get(k)||[0,0];
     t[0]+=r.guarded.interval-r.base.interval;
     t[1]+=r.guarded.interval-r.adaptive.interval;
     totals.set(k,t);
   }
   assert.equal(totals.size,15);
   console.log(rows===replay?"replay":"fresh",f,"lower than original, adaptive",...[0,1].map(i=>[...totals.values()].filter(t=>t[i]<0).length));
 }
}
assert.deepEqual(run(1,true,fourth()).rows,fresh.rows.filter(r=>r.cohort===1));
console.log("Guarded checks passed");
