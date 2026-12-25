"use strict";
const assert=require("node:assert/strict");
const {budgetSearch}=require("../src/allocation_steps");
const {setup}=require("../src/cohort_calibration");
const {replayReservations,reviewAccess}=require("../src/shared_pregnancies");
const result=budgetSearch(12,4,4,0,undefined,{extra:50,duration:4},true);
const {report,data,paid,schedule}=setup();
const {ranking}=result.budgetSearch;
assert.equal(ranking.length,6);
for(const row of ranking){
 const replay=replayReservations(report,data,{...paid,extra:50,duration:4},{...schedule,labLag:4,scanLag:4},row.plan);
 assert.equal(row.outcomes.length,96);
 assert.equal(new Set(row.outcomes.map(o=>o.surge+","+o.pause)).size,96);
 for(const o of row.outcomes){
   const cases=reviewAccess(replay,o).sort((a,b)=>a.person-b.person);
   assert.equal(o.readings,cases.reduce((n,c)=>n+c.interrupted,0));
   assert.equal(o.blood,cases.filter(c=>c.bloodAfter).length);
   assert.deepEqual(o.served,cases.filter(c=>c.bloodAfter&&c.interrupted).map(c=>c.name));
   assert.equal(o.both,o.served.length);
 }
 assert.equal(row.both,Math.min(...row.outcomes.map(o=>o.both)));
 assert.equal(row.witness.both,row.both);
 assert.equal(row.worst,0);
 assert.deepEqual(row.always,report.people.map(p=>p.name).filter(n=>row.outcomes.every(o=>o.served.includes(n))));
}
assert.equal(result.scenario.surge,ranking[0].witness.surge);
assert.equal(result.scenario.pause,ranking[0].witness.pause);
console.log("576 fixed-plan replays passed",ranking.map(r=>[r.plan.total,r.both,Math.max(...r.outcomes.map(o=>o.both))]));
