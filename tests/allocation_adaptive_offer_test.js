"use strict";
const assert=require("node:assert/strict");
const {makeQueue}=require("../src/allocation_adaptive_offer");
const access={reachable:()=>true,attendance:()=>.5};
const pair=[1,2].map(cohort=>({cohort,planned:1}));
function scenario(hit){
 let current;
 const step=makeQueue(7,access,(r,d)=>{
   assert.equal(d,current);
   return (d===7&&hit)||d===9?0:.9;
 });
 const log=[];
 for(current=1;current<=9;current++){
   log.push(...step(current,current>7?1:0,current===7?pair:[]));
 }
 return log.map(x=>[x.day,x.cohort,x.accepted]);
}
assert.deepEqual(scenario(true),[[7,1,true],[8,2,false],[9,2,true]]);
assert.deepEqual(scenario(false),[[7,1,false],[8,1,false],[9,1,true]]);
const step=makeQueue(1,access,()=>.9);
assert.deepEqual(step(1,1,pair).map(x=>[x.cohort,x.extra]),[[1,false],[2,true]]);
assert.throws(()=>step(3,1,[]));
console.log("Current-day draws, reuse, retries and day ordering passed");
const rows=require("../fixtures/allocation_adaptive_offer.json"),fixed=require("../fixtures/allocation_protected_offer.json");
assert.equal(rows.length,2016);
for(const interval of [28,14,7]){
 const totals={early:0,third:0,regularGain:0,earlier:0,later:0,new:0,lost:0};
 rows.forEach((r,i)=>{
   const f=fixed[i],s=r.stats[interval];
   assert.deepEqual(r.key,f.key);
   assert.equal(r.n,f.n);
   assert.deepEqual(r.base,f.base);
   assert(s.offers<=Math.floor(120/interval)*r.n&&s.third<=s.offers);
   totals.early+=s.offers;totals.third+=s.third;
   totals.regularGain+=s.regular-(s.baseline-f.stats[interval].unused);
   s.returns.forEach((w,j)=>{
     assert.equal(w[0]+w[1]+w[2]+w[4],r.base[2*j+1]);
     const size=v=>v.slice(0,6).reduce((a,b)=>a+b,0);
     assert.equal(size(w),size(f.stats[interval].returns[j]));
     totals.earlier+=w[0];totals.later+=w[2];totals.new+=w[3];totals.lost+=w[4];
   });
 });
 console.log(interval,JSON.stringify(totals));
}
