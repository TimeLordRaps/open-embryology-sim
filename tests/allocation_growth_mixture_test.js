"use strict";
const assert=require("node:assert/strict");
const {mix,sequential,run}=require("../src/allocation_growth_mixture");
const models=[-2,-1,0,1,2].map(mean=>({mean,variance:1}));
const single=mix([models[2]],[0]);
assert.ok(Math.abs(single.high-1.2815515655446004)<1e-6);
assert.ok(Math.abs(single.high+single.low)<1e-8);
const equal=mix(models,Array(5).fill(0));
assert.ok(equal.high>single.high&&equal.low<single.low);
const hidden=()=>{throw Error("Access to unavailable result")};
const input=Array.from({length:8},(_,i)=>({models,noise:1,release:i===0?4:i===1?4:i===2?12:null,read:i<2?()=>2:hidden}));
const a=sequential(input);
const b=sequential(input.map((c,i)=>i?c:{...c,read:()=>-2}));
assert.deepEqual(a.slice(0,4),b.slice(0,4));
assert.notDeepEqual(a[4],b[4]);
assert.equal(a[4].used,2);
assert.ok(Math.abs(a[4].weights[4]/a[4].weights[2]-Math.exp(2))<1e-10);
assert.deepEqual(a[3].weights,[.2,.2,.2,.2,.2]);
assert.throws(()=>sequential([{...input[0],release:0}]));
const rows=require("../fixtures/allocation_growth_mixture.json");
const baseline=require("../fixtures/allocation_growth_stress.json");
assert.equal(rows.length,360);
for(const r of rows){
 for(const c of r.checkpoints){
   assert.ok(Math.abs(c.weights.reduce((a,b)=>a+b,0)-1)<1e-10);
   assert.ok(c.weights.every(x=>x>=0));
   if(c.day<30)assert.ok(!c.used&&c.weights.every(x=>x===.2));
 }
}
for(const r of baseline){
 const parts=rows.filter(x=>x.world===r.world&&x.cohort===r.cohort&&x.factor===r.factor);
 assert.equal(parts.length,3);
 for(const key of ["covered","interval","absolute"])
   assert.ok(Math.abs(parts.reduce((s,x)=>s+x.original[key],0)-(key==="absolute"?r.absolute*r.raw.n:r.raw[key]))<1e-7);
}
assert.deepEqual(run(1),rows.filter(x=>x.cohort===1));
console.log("Release isolation, analytic weights, 120 baseline comparisons and first cohort replay passed");
