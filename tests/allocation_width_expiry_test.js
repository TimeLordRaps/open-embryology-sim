"use strict";
const assert=require("node:assert/strict");
const {adaptive}=require("../src/allocation_adaptive_width");
const {run}=require("../src/allocation_reliability_shift");
const models=Array.from({length:5},()=>({mean:0,variance:4}));
const sample=y=>Array.from({length:70},(_,i)=>({models,noise:2,release:i===0?40:i===1?47:null,read:()=>{if(i>1)throw Error("Unavailable");return y;}}));
const a=adaptive(sample(6),true),b=adaptive(sample(0),true);
assert.deepEqual(a.slice(0,40),b.slice(0,40));
for(const i of [40,44])assert.equal(a[i].origin.k,Math.sqrt(38/31));
for(const i of [45,47,54,55,61,62])assert.equal(a[i].origin.n,0);
for(const [day,n] of [[39,0],[40,1],[46,1],[47,2],[54,2],[55,1],[61,1],[62,0]]){
 assert.equal(a[day].released.n,n);
 assert.equal(a[day].released.k,Math.sqrt((30+8*n)/(30+n)));
}
assert.equal(a[62].n,2);
assert.equal(a[46].week.n,1);
assert.equal(a[47].week.n,1);
assert.equal(a[54].week.n,0);
assert.equal(a[54].released.n,2);
const w=require("../fixtures/allocation_width_expiry.json");
const old=require("../fixtures/allocation_reliability_shift.json");
assert.equal(w.length,5184);
for(const [i,r] of w.entries()){
 for(const key of ["cohort","pattern","direction","every","outage","j","start"])assert.equal(r[key],old[i][key]);
 for(const age of ["released","origin","week"]){
   assert.ok(r[age].used>=0&&r[age].used<=r.used);
   for(const k of ["all","recent","confirmed","confirmHigh","confirmLow"]){
     const m=r[age][k];
     assert.ok(m.covered>=old[i].base.covered&&m.covered<=20&&m.interval>=m.width-1e-8);
   }
 }
}
const replay=run(1,true);
assert.deepEqual(replay,w.filter(r=>r.cohort===1).map((r,i)=>({...old[i],...r})));
console.log("Expiration, overdue reports, release isolation, row alignment and first cohort passed");
for(const d of ["rise","fall"])for(const age of ["released","origin","week"]){
 const totals=new Map();
 for(const [i,r] of w.entries())if(r.start>=60&&r.direction===d){
   const k=[r.pattern,r.every,r.outage].join("/");
   const t=totals.get(k)||[0,0];
   t[0]+=r[age].recent.interval-old[i].recent.interval;
   t[1]+=r[age].recent.interval-old[i].base.interval;
   totals.set(k,t);
 }
 console.log(d,age,"lower than full and original",...[0,1].map(i=>[...totals.values()].filter(t=>t[i]<-1e-8).length));
}
