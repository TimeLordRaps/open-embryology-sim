"use strict";
const assert=require("node:assert/strict");
const {budgetSearch}=require("../src/allocation_steps");
const {setup}=require("../src/cohort_calibration");
const {replayReservations,reviewAccess}=require("../src/shared_pregnancies");
for(const args of [[9,4,2,0],[16,4,2,21],[16,4,2,NaN],[12.5,4,2,1]])
 assert.throws(()=>budgetSearch(...args),RangeError);
const progress=[];
const result=budgetSearch(12,4,2,0,(i,n)=>progress.push([i,n]));
const {ranking}=result.budgetSearch;
const {report,data,paid,schedule}=setup();
assert.equal(ranking.length,6);
assert.deepEqual(progress,ranking.map((_,i)=>[i,6]));
for(const r of ranking){
 const replay=replayReservations(report,data,paid,{...schedule,labLag:4,scanLag:2},r.plan);
 const cases=reviewAccess(replay,{surge:0,pause:0});
 assert.equal(r.readings,cases.reduce((n,a)=>n+a.interrupted,0));
 assert.equal(r.blood,cases.filter(a=>a.bloodAfter).length);
 assert.equal(r.both,cases.filter(a=>a.bloodAfter&&a.interrupted).length);
 assert.equal(r.worst,0);
}
console.log("Zero widening, direct replay",ranking.map(r=>[r.plan.total,r.both,r.readings,r.blood]));
