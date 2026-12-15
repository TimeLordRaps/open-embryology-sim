"use strict";
const assert=require("node:assert/strict");
const data=require("../fixtures/allocation_repeat_access_audit.json");
const prior=require("../fixtures/allocation_recovery_reset.json").slice(8);
assert.deepEqual(data.map(p=>p.id),[15,16,17,18]);
for(const [index,{bins}] of data.entries()){
 assert.equal(bins.length,72);
 for(const g of prior[index].groups){
   const parts=bins.filter(b=>["direction","pattern","every","outage"].every(k=>g[k]===b[k])).sort((a,b)=>a.stage-b.stage);
   const wait=g.every+(g.outage?20:0);
   assert.deepEqual(parts.map(b=>b.stage),[0,1,2]);
   assert.deepEqual(parts.map(b=>b.n),[wait,g.every,60-wait-g.every].map(n=>36*n));
   const total=f=>parts.reduce((s,b)=>s+b[f],0);
   assert.equal(total("reverted"),g.reset.reverted);
   for(const [field,metric] of [["delta","interval"],["extraWidth","width"],["addedCoverage","covered"]]){
     assert.ok(Math.abs(total(field)-(g.reset[metric]-g.base[metric]))<1e-7);
   }
   for(const b of parts)assert.ok(b.widened+b.reverted<=b.n&&b.addedCoverage<=b.widened&&b.addedCoverage>=0);
 }
}
for(const d of ["fall","rise"])for(const outage of [false,true]){
 const list=data.flatMap(p=>p.bins).filter(b=>b.direction===d&&b.outage===outage);
 const total=(a,k)=>a.reduce((s,r)=>s+r[k],0);
 console.log(d,outage,[0,1,2].map(i=>{
   const a=list.filter(b=>b.stage===i);
   return [total(a,"n"),total(a,"delta")/total(list,"n"),total(a,"widened")/total(a,"n")];
 }));
}
console.log("All 96 settings reconciled for workload, width, coverage and score");
