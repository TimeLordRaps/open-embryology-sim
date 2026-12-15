"use strict";
const assert=require("node:assert/strict");
const {allocate}=require("../src/allocation_staggered");
const prior=require("../fixtures/allocation_shared_repeats.json").filter(r=>!r.outage);
const rows=require("../fixtures/allocation_staggered.json");
assert.equal(rows.length,2304);
assert.deepEqual(rows.filter(r=>!r.stagger&&!r.reserve).map(({load,stagger,reserve,...x})=>x),prior);
const seen=new Set();
for(const r of rows){
 const {id,direction,every,mode,cap,flex,stagger,reserve}=r;
 const key=JSON.stringify([id,direction,every,mode,cap,flex,stagger,reserve]);
 assert.ok(!seen.has(key));seen.add(key);
 const tally=Array(stagger?131:120).fill(0);
 assert.equal(r.results.length,12);
 for(const [i,c] of r.results.entries()){
   assert.equal(new Set(c.days.map(d=>Math.floor((d-1)/every))).size,c.days.length);
   for(const d of c.days){
     assert.ok(d>=1&&d<=120);
     tally[d-1+(stagger?i:0)]++;
   }
   const cut=49+(i+3*(id-19))%12;
   const second=c.days.filter(d=>d>cut)[1];
   assert.equal(c.wait,second<cut+60?second-cut:null);
   assert.ok(c.covered>=0&&c.covered<=180&&Number.isFinite(c.interval));
 }
 assert.deepEqual(tally,r.load);
 tally.forEach((n,i)=>assert.ok(n+Number(reserve&&[0,2,4].includes(i%7))<=cap));
}
const pairs=Array.from({length:12},()=>Array.from({length:120},()=>({noise:1,pair:[[0,0,0],[1,1,1]]})));
const plan=a=>allocate(a,10,"responsive",2,true,{stagger:true,reserve:true});
const base=plan(pairs);
const masked=pairs.map((a,i)=>a.map((r,j)=>base.days[i].includes(j+1)?r:null));
assert.deepEqual(plan(masked),base);
console.log("2304 capacity checks and 576 exact replays passed");
for(const stagger of [false,true])for(const reserve of [false,true])for(const flex of [false,true]){
 const cases=rows.filter(r=>r.direction==="fall"&&r.every===10&&r.mode==="responsive"&&r.cap===2&&r.flex===flex&&r.stagger===stagger&&r.reserve===reserve).flatMap(r=>r.results);
 console.log(stagger,reserve,flex,cases.reduce((s,c)=>s+c.days.length,0)/4,cases.reduce((s,c)=>s+(c.wait??60),0)/48,cases.reduce((s,c)=>s+c.interval,0)/8640);
}
