"use strict";
const assert=require("node:assert/strict");
const {visits}=require("../src/allocation_attendance");
const {candidates,evaluate}=require("../src/allocation_eligibility");
const days=Array.from({length:12},(_,i)=>i?[]:[5]);
const plan={days,every:5,reserve:false,cap:1};
const list=(planned,day,index=0)=>({cohort:0,planned,day,index});
function make(first){
 return candidates(plan,[first,...Array.from({length:11},()=>[])]);
}
const sample=make([list(5,5),list(5,1,1),list(6,2)]);
assert.deepEqual(evaluate(plan,sample,"block"),[1,1,1,1,1,1,0]);
assert.deepEqual(evaluate(plan,sample,"named"),[1,1,1,1,1,1,1]);
assert.deepEqual(evaluate(plan,sample,"hold"),[1,1,1,1,1,1,1]);
assert.equal(sample[0][1][0].block,false);
const lost=make([list(5,null),list(5,5,1),list(6,3)]);
assert.equal(evaluate(plan,lost,"named")[2],0);
assert.equal(evaluate(plan,lost,"hold")[2],1);
assert.equal(evaluate(plan,lost,"block")[2],1);
const cross=make([list(5,8),list(6,null)]);
assert.equal(evaluate(plan,cross,"block")[2],0);
assert.equal(evaluate(plan,cross,"any")[2],1);
assert.throws(()=>evaluate(plan,cross,"unknown"));
const rows=require("../fixtures/allocation_eligibility.json");
const baseline=require("../fixtures/allocation_attendance.json");
assert.equal(rows.length,2016);
let n=0;
for(const [index,r] of rows.entries()){
 const old=baseline[index];
 for(const [i,t] of r.trials.entries()){
   n++;
   assert.deepEqual(t[0].slice(0,4),old.trials[i]);
   assert.ok(t[0][3]>=t[1][3]&&t[1][3]>=t[2][3]);
   for(const v of t){
     for(let j=0;j<3;j++)assert.ok(v[4+j]<=v[j]&&v[j]<=v[3]);
   }
   assert.deepEqual(t[2].slice(0,3),t[2].slice(4));
 }
}
for(const site of require("../fixtures/allocation_irregular.json"))for(const shock of ["shared","individual","cancel"]){
 const records=visits(site.counts.independent,site.id,40,0,shock).flat();
 assert.equal(new Set(records.map(x=>[x.cohort,x.planned,x.index].join("/"))).size,1440);
 assert.equal(records.filter(x=>x.day===null).length,shock==="cancel"?576:0);
}
console.log(n,"unrestricted trials reproduced, identity, cancellation, cross-block and bounds checks passed");
for(const rate of [0,20,40]){
 const trials=rows.filter(r=>r.kind==="independent"&&r.rate===rate&&r.shock==="individual"&&r.cap===2&&r.reserve&&r.every===10).flatMap(r=>r.trials);
 for(let k=0;k<4;k++)console.log(rate,k,...[0,1,2,3,4,5,6].map(j=>(trials.reduce((s,t)=>s+t[k][j],0)/trials.length).toFixed(2)));
}
