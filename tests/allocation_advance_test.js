"use strict";
const assert=require("node:assert/strict");
const {advance}=require("../src/allocation_advance");
const {setup}=require("../src/cohort_calibration");
const {reviewAccess,replayReservations}=require("../src/shared_pregnancies");
const result=advance(12,4,3,{extra:3,duration:4});
const {report,data,paid,schedule}=setup();
const {ranking}=result.budgetSearch;
assert.equal(ranking.length,6);
let count=0;
for(const row of ranking){
 assert.equal(new Set(row.scores.map(r=>r.order)).size,66);
 for(const score of row.scores){
   const replay=replayReservations(report,data,{...paid,extra:3,duration:4},
     {...schedule,order:score.order,labLag:4,scanLag:3},row.plan);
   let both=8,readings=48,always=report.people.map(p=>p.name);
   for(let surge=0;surge<=7;surge++)for(let pause=-4;pause<=7;pause++){
     const cases=reviewAccess(replay,{surge,pause});
     const names=cases.filter(c=>c.bloodAfter&&c.interrupted).map(c=>c.name);
     both=Math.min(both,names.length);
     readings=Math.min(readings,cases.reduce((n,c)=>n+c.interrupted,0));
     always=always.filter(n=>names.includes(n));
     count++;
   }
   assert.deepEqual([both,always.length,readings],[score.both,score.always,score.readings]);
   assert.ok(row.both>=both);
   if(score.order===row.order)assert.deepEqual(row.always,always);
 }
}
assert.equal(count,38016);
assert.equal(result.results[0].moves.length,0);
assert.deepEqual(result.results[0].cases.filter(c=>c.both).map(c=>c.name),ranking[0].witness.served);
console.log(count,"direct access comparisons",ranking[0].plan,ranking[0].witness);
const {compare}=require("../src/allocation_advance");
const base={...ranking[0],longitudinal:{maximum:20,average:8}};
const improved={...base,longitudinal:{maximum:19,average:9}};
assert.ok(compare(improved,base,"longitudinal")<0);
assert.ok(compare({...improved,both:base.both-1},base,"longitudinal")>0);
assert.ok(compare({...improved,always:base.always.slice(1)},base,"longitudinal")>0);
assert.ok(compare({...base,longitudinal:{maximum:20,average:7}},base,"longitudinal")<0);
assert.equal(result.budgetSearch.alternatives.length,4);
assert.ok(ranking.every(row=>!row.longitudinal));
console.log("Access priority and default search preserved");
