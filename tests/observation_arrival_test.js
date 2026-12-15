"use strict";
const assert=require("node:assert/strict");
const {replayArrivals,scheduleReports}=require("../src/observation_alarm");
const {records}=require("../fixtures/observation_arrival.json");
const prior=require("../fixtures/observation_alarm.json");
const row={base:0,carry:0,fresh:0,same:{forecast:{mean:0},first:true}};
const run=(rows,schedule,limit=6)=>replayArrivals(rows,"same","all",[.5,1,10],2,4,limit,schedule);
const big={...row,base:50};
assert.equal(run([big,row],[3,2]).status,"mixed");
assert.equal(run([big,row],[3,3]).status,"early");
assert.equal(run([big,row],[3,2],2).status,"pending");
assert.equal(run([big,row],[null,null]).status,"unobserved");
assert.throws(()=>run([row,row],[1,1]));
const hidden=[row,row,row];Object.defineProperty(hidden,0,{get(){throw Error("delayed read")}});
Object.defineProperty(hidden,2,{get(){throw Error("lost read")}});
assert.deepEqual(run(hidden,[5,2,null],4).trace.map(x=>x.position),[2]);
const key=r=>[r.seed,r.mode,r.threshold,r.name].join("/");
const old=new Map(prior.records.map(r=>[key(r),r]));
assert.equal(new Set(records.map(r=>key(r)+r.profile)).size,7200);
for(const r of records){
 assert.equal(r.received+r.lost,211);
 assert.equal(r.pending,0);
 const base=old.get(key(r));
 if(["instant","fixed"].includes(r.profile)){
   for(const field of ["status","position","delay","channel"])assert.equal(r[field],base[field]);
   if(r.position)assert.equal(r.arrival,r.position+(r.profile==="fixed"?10:0));
 }
 if(r.status==="detected")assert.ok(r.position>=81&&r.elapsed===r.arrival-81);
}
for(const profile of ["instant","fixed","jitter","loss"]){
 const schedule=scheduleReports(211,910066,profile);
 const rows=Array(211).fill(row);
 const full=run(rows,schedule,231);
 for(let limit=0;limit<=231;limit++){
   const prefix=run(rows,schedule,limit);
   assert.deepEqual(prefix.trace,full.trace.filter(t=>t.arrival<=limit));
   assert.equal(prefix.received+prefix.lost+prefix.pending,Math.min(limit,211));
 }
 for(const name of ["stable","positive","variable","reversed"]){
   const group=records.filter(r=>r.mode==="same"&&r.threshold===6&&r.profile===profile&&r.name===name);
   const delays=group.filter(r=>r.elapsed!==null).map(r=>r.elapsed).sort((a,b)=>a-b);
   const n=delays.length;
   console.log(profile,name,...["false","early","mixed","detected","missed"].map(status=>group.filter(r=>r.status===status).length),n?(delays[Math.floor((n-1)/2)]+delays[Math.floor(n/2)])/2:null);
 }
}
