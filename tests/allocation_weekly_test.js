"use strict";
const assert=require("node:assert/strict");
const {setup}=require("../src/cohort_calibration");
const {reviewAccess,replayReservations}=require("../src/shared_pregnancies");
const {assess}=require("../src/allocation_advance");
const {weekly,catalogOrder,chooseWeek}=require("../src/allocation_weekly");
const {report,data,paid,schedule}=setup();
assert.deepEqual(chooseWeek([[0],[6]],[],[false,true]),[6]);
assert.deepEqual(chooseWeek([[0],[6]],[7],[false,true]),[0]);
const histories=new Map();
let divergent=0,checks=0;
for(const [extra,duration] of [[0,0],[3,4],[17,2],[50,4]]){
 const runs=data.schedules.map(s=>replayReservations(report,data,{...paid,extra,duration},
   {...schedule,order:s.name,scanLag:2,labLag:4},{scan:6,laboratory:1,backup:0,credits:14}));
 const catalog=runs.map((r,i)=>catalogOrder(r,data.schedules[i].tickets,2));
 const fixed=assess(runs[0]);
 const result=weekly(fixed,catalog,runs[0],2);
 for(const o of result.outcomes){
   const replay=runs.find(r=>r.selection.order===o.order);
   const access=reviewAccess(replay,o).sort((a,b)=>a.person-b.person);
   assert.deepEqual(o.served,access.filter(c=>c.interrupted&&c.bloodAfter).map(c=>c.name));
   const first=replay.labs.find(l=>l.pause===o.pause).first;
   const releases=replay.scans.find(s=>s.surge===o.surge).releases;
   const prefix=[];
   let remaining=66;
   for(const w of o.weeks){
     assert.deepEqual(w.blood,first.map(t=>t!==null&&t<=w.week));
     assert.ok(w.remaining>=1&&w.remaining<=remaining);
     remaining=w.remaining;
     const expected=[];
     releases.forEach((row,i)=>row.flat().forEach((t,j)=>{if(t===w.week+2)expected.push(6*i+j)}));
     assert.deepEqual([...w.tickets].sort((a,b)=>a-b),expected);
     prefix.push([w.blood,w.tickets.length]);
     const key=JSON.stringify(prefix);
     if(histories.has(key)){
       assert.deepEqual(w.tickets,histories.get(key));
       checks++;
     }else histories.set(key,w.tickets);
   }
   if(o.order!==fixed.order)divergent++;
 }
 console.log({extra,duration,weekly:result.both,fixed:fixed.both,improved:result.improved,reduced:result.reduced});
}
assert.ok(checks>0&&divergent>0);
console.log({checks,divergent});
