"use strict";
const assert=require("node:assert/strict");
const {assess,informed}=require("../src/allocation_advance");
const {setup}=require("../src/cohort_calibration");
const {replayReservations,reviewAccess}=require("../src/shared_pregnancies");
const names=["A","B","C"];
function objective(outcomes){
 return [Math.min(...outcomes.map(o=>o.both)),names.filter(n=>outcomes.every(o=>o.served.includes(n))).length,
   Math.min(...outcomes.map(o=>o.readings)),outcomes.reduce((n,o)=>n+o.both,0)];
}
function compare(a,b){
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return b[i]-a[i];
 return 0;
}
let seed=11;
function draw(n){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return Math.floor(seed*n/4294967296);
}
for(let trial=0;trial<100;trial++){
 const rows=[0,1,2].map(order=>({order,outcomes:[0,1,2,3].map(surge=>{
   const served=names.filter(()=>draw(2));
   return {surge,pause:0,served,both:served.length,readings:served.length+draw(4)};
 })}));
 const fixed=rows[0];
 fixed.always=names.filter(n=>fixed.outcomes.every(o=>o.served.includes(n)));
 const picked=informed(rows,names,fixed);
 const all=Array.from({length:81},(_,code)=>objective(rows[0].outcomes.map((_,i)=>rows[Math.floor(code/3**i)%3].outcomes[i])));
 const best=all.sort(compare)[0];
 assert.deepEqual(objective(picked.outcomes),best);
 assert.deepEqual([picked.both,picked.always.length,picked.readings,picked.totalAccess],best);
}
// Opposite winning orders demonstrate that equality is not built into the comparison.
const crossing=[0,1].map(order=>({order,always:[],outcomes:[0,1].map(surge=>({
 surge,pause:0,served:order===surge?["A"]:[],both:Number(order===surge),readings:1
}))}));
const benefit=informed(crossing,names,crossing[0]);
assert.equal(benefit.both,1);
assert.equal(benefit.improved,1);
assert.deepEqual(benefit.always,["A"]);
const {report,data,paid,schedule}=setup();
const orders=data.schedules.map(s=>s.name);
for(const extra of [3,6,17]){
 const replays=orders.map(order=>replayReservations(report,data,{...paid,extra,duration:4},
     {...schedule,order,labLag:4,scanLag:2},{scan:6,laboratory:1,backup:0,credits:14}));
 const rows=replays.map(assess);
 const fixed=rows.slice().sort((a,b)=>compare([a.both,a.always.length,a.readings,a.totalAccess],[b.both,b.always.length,b.readings,b.totalAccess]))[0];
 const known=informed(rows,report.people.map(p=>p.name),fixed);
 for(const o of known.outcomes){
   const direct=reviewAccess(replays[orders.indexOf(o.order)],o).sort((a,b)=>a.person-b.person);
   assert.deepEqual(o.served,direct.filter(c=>c.interrupted&&c.bloodAfter).map(c=>c.name));
   assert.equal(o.readings,direct.reduce((n,c)=>n+c.interrupted,0));
 }
 console.log({extra,fixed:fixed.both,known:known.both,total:[fixed.totalAccess,known.totalAccess],improved:known.improved,reduced:known.reduced,displaced:known.displaced});
}
