"use strict";
const assert=require("node:assert/strict");
const {ledger,rules}=require("../src/allocation_repeat_ledger");
const {visits}=require("../src/allocation_attendance");
const {reserved}=require("../src/allocation_staggered");
const plan={days:Array.from({length:12},(_,i)=>i?[]:[5,10]),every:5,reserve:false,cap:1};
const v=(planned,day,index=0)=>({cohort:0,planned,day,index});
const example=(a,k="any")=>ledger(plan,[a,...Array.from({length:11},()=>[])],k);
const cancelled=example([v(5,null),v(5,1,1)]);
assert.equal(cancelled.summary.subOpen,1);
assert.equal(cancelled.entries[0].closed,null);
const later=example([v(5,7),v(5,2,1),v(10,10)],"named");
assert.equal(later.summary.later,1);
assert.equal(later.entries[0].closed,7);
const credit=example([v(5,7),v(10,10)]);
assert.equal(credit.summary.credited,1);
assert.equal(credit.summary.same,1);
assert.equal(credit.entries[1].substitute,7);
const blocked=example([v(5,7),v(10,7)]);
assert.equal(blocked.summary.capacity,1);
assert.equal(example([v(10,2)]).summary.early,1);
assert.equal(example([v(5,5),v(5,3,1)]).summary.same,1);
const results=require("../fixtures/allocation_repeat_ledger.json");
const old=require("../fixtures/allocation_eligibility.json");
assert.equal(results.length,old.length);
let n=0;
for(const [i,r] of results.entries()){
 for(const k of ["id","kind","rate","shock","cap","reserve","every"])assert.equal(r[k],old[i][k]);
 assert.equal(r.trials.length,old[i].trials.length);
 for(const [t,trial] of r.trials.entries())for(const [j,s] of trial.entries()){
   assert.equal(s.filled,old[i].trials[t][j][2]);
   assert.equal(s.direct,old[i].trials[t][j][6]);
   assert.equal(s.requests,s.direct+s.credited+s.same+s.later+s.cancelled+s.early+s.capacity);
   assert.ok(s.subOpen<=s.cancelled+s.early+s.capacity);
   n++;
 }
}
for(const site of require("../fixtures/allocation_irregular.json"))for(const p of site.rows.filter(x=>x.direction==="fall"&&x.mode==="end"&&x.policy==="match")){
 const lists=visits(site.counts[p.kind],site.id,40,0,"individual");
 for(const rule of rules){
   const {entries,live}=ledger(p,lists,rule);
   const load=live.map(a=>a.length);
   for(const r of entries){
     if(r.closed!==null)assert.equal(r.closed,r.arrival);
     if(["later","same"].includes(r.status))load[r.closed-1]++;
   }
   load.forEach((v,d)=>assert.ok(v+reserved(d+1,p.reserve)<=p.cap));
 }
}
console.log(n,"reconciliations, identity fixtures and spare capacity checks passed");
const a=results.filter(r=>r.kind==="independent"&&r.rate===20&&r.shock==="individual"&&r.cap===2&&r.reserve&&r.every===10).flatMap(r=>r.trials);
for(let k=0;k<4;k++)console.log(rules[k],...Object.keys(a[0][k]).map(f=>(a.reduce((s,t)=>s+t[k][f],0)/a.length).toFixed(2)));
