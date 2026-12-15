"use strict";
const assert=require("node:assert/strict");
const {thirdQueue}=require("../src/allocation_third_queue");
const ordinary=day=>[1,2,3].map(cohort=>({cohort,planned:1,day,accepted:cohort===3&&day===3}));
const access={reachable:(c,d)=>c!==1||d>4,attendance:()=>.5};
const step=thirdQueue(access,(x,d)=>d===5?0:.8);
assert.deepEqual(step(1,[],0,false),[]);
assert.deepEqual(step(2,ordinary(2),1,true),[]);
assert.deepEqual(step(3,ordinary(3),1,true),[]);
assert.deepEqual(step(4,[],0,true).map(x=>[x.cohort,x.extra,x.accepted]),[[2,true,false]]);
assert.deepEqual(step(5,[],1,true).map(x=>[x.cohort,x.extra,x.accepted]),[[1,false,true]]);
assert.deepEqual(step(6,[],2,true),[]);
assert.throws(()=>step(8,[],1,true));
console.log("Delay, reachability, ordinary success exclusion, slot source and no fourth attempt passed");
const rows=require("../fixtures/allocation_third_queue.json");
assert.equal(rows.length,2016);
const gains=s=>s.gains[0]+s.gains[1];
for(const d of [0,28,14,7]){
 const sum={spare:0,extra:0,A:0,B:0,new:0,lost:0};
 for(const r of rows){
   const s=r.stats[d];
   assert(s.extra<=(d?Math.floor(120/d)*r.n:0));
   assert(gains(s)<=s.spare+s.extra);
   assert.equal(gains(s)-gains(r.stats[0]),s.new-s.lost);
   for(const k of ["spare","extra","new","lost"])sum[k]+=s[k];
   sum.A+=s.gains[0];sum.B+=s.gains[1];
 }
 console.log(d,JSON.stringify(sum));
}
