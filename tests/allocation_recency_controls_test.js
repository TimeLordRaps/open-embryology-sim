"use strict";
const assert=require("node:assert/strict");
const {spread,adaptive}=require("../src/allocation_adaptive_width");
const {build}=require("../src/allocation_recency_controls");
const rows=require("../fixtures/allocation_recency_controls.json");
const prior=require("../fixtures/allocation_width_expiry.json");
assert.deepEqual(spread([],0),[]);
assert.throws(()=>spread([1],2));
assert.deepEqual(spread([0,1,2,3,4,5,6],3),[1,3,5]);
for(let n=1;n<=120;n++)for(let m=1;m<=n;m++){
 const ids=spread(Array.from({length:n},(_,i)=>i),m);
 assert.equal(new Set(ids).size,m);
 assert.ok(ids.every(x=>x>=0&&x<n));
}
const models=Array.from({length:5},()=>({mean:0,variance:4}));
const sample=y=>adaptive(Array.from({length:15},(_,i)=>({models,noise:2,release:i+1,read:()=>i===14?assert.fail("Future reading"):i<7?y:Math.sqrt(12)})),"controls");
const a=sample(Math.sqrt(12)),b=sample(0);
assert.equal(a[0].weekScaled.k,1);
assert.equal(a[14].n,14);
assert.equal(a[14].spread.n,7);
assert.ok(Math.abs(a[14].weekScaled.k-Math.sqrt(29/22))<1e-12);
assert.ok(Math.abs(a[14].week.k-Math.sqrt(44/37))<1e-12);
assert.equal(a[14].weekScaled.k,b[14].weekScaled.k);
assert.notEqual(a[14].spreadScaled.k,b[14].spreadScaled.k);
assert.equal(rows.length,5184);
assert.deepEqual(build(1),rows.filter(x=>x.cohort===1));
for(const direction of ["rise","fall"]){
 const groups=new Map();
 rows.forEach((r,i)=>{
   if(r.direction!==direction||r.start<60)return;
   const key=[r.pattern,r.every,r.outage].join("/");
   const v=groups.get(key)||[0,0,0,0];
   const scores=[prior[i].week,r.spread,r.weekScaled,r.spreadScaled];
   scores.forEach((x,j)=>v[j]+=x.recent.interval);
   groups.set(key,v);
 });
 assert.equal(groups.size,12);
 for(const [i,j] of [[0,1],[2,3],[0,2],[1,3]]){
   const diffs=[...groups.values()].map(x=>(x[i]-x[j])/2160);
   console.log(direction,i,j,diffs.filter(x=>x<0).length,Math.min(...diffs),Math.max(...diffs));
 }
}
console.log("Matched counts, analytic prior ratios, time isolation and replay passed");
