"use strict";
const assert=require("node:assert/strict");
const {setup}=require("../src/cohort_calibration");
const {replayReservations}=require("../src/shared_pregnancies");
const {catalogOrder}=require("../src/allocation_weekly");
const {continueScans}=require("../src/allocation_continuation");
const {ensemble}=require("../src/allocation_ensemble");
const {report,data,paid,schedule}=setup();
const study=report.schedules[0].results[0].study;
for(const capacity of [4,6,8,10]){
 const replay=replayReservations(report,data,paid,{...schedule,scanLag:2,labLag:4},
   {scan:capacity,laboratory:2,backup:0,credits:30});
 const order=schedule.order;
 const jobs=catalogOrder(replay,data.schedules.find(s=>s.name===order).tickets,2);
 const score=require("../src/allocation_advance").followupScore(report,data,replay,paid.extra,2);
 assert.equal(score.starts.length,8);
 assert.equal(score.eligible,48);
 assert.equal(score.minimum,capacity===10?10:0);
 for(const surge of [0,1,2,3,4,5,6,7]){
   const weeks=jobs.bySurge.get(surge).map((tickets,week)=>({week,tickets}));
   const outcome={weeks,surge,order};
   const q=continueScans(report,data,replay.plan,outcome,paid.extra,2);
   const all=q.cases.flat(2);
   assert.equal(all.length,72);
   assert.equal(new Set(all.map(t=>[t.person,t.metric,t.gestation].join())).size,72);
   let remaining=6;
   for(const w of q.ledger){
     assert.equal(w.opening,remaining);
     const total=remaining+3+(w.week===surge?17:0)+([0,4].includes(w.week)?24:0)+all.filter(t=>t.submitted===w.week).length;
     assert.equal(w.processed,Math.min(total,capacity));
     remaining=total-w.processed;
     assert.equal(w.closing,remaining);
     assert.ok(all.filter(t=>t.processed===w.week).length<=capacity);
   }
   assert.equal(q.carry,q.ledger[8].opening);
   for(const t of all){
     assert.ok(t.processed>=t.submitted);
     assert.equal(t.release,t.processed+2);
     assert.equal(t.gestationalRelease,t.gestation+t.release-t.submitted);
   }
   const changed=structuredClone(outcome);
   changed.weeks[0].tickets.push(99);
   assert.throws(()=>continueScans(report,data,replay.plan,changed,paid.extra,2),/commitments/);
   const dates=q.cases[0].map(row=>row.map(t=>t.gestationalRelease));
   const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),1024,2,dates);
   const {queued,delayed}=f.bands.stresses[0].followups;
   for(let j=0;j<3;j++)for(const row of queued[j]){
     assert.deepEqual(row.used,dates.flatMap((d,k)=>d[j]<row.week?[f.visits[k].week]:[]));
   }
   const eligible=all.filter(t=>t.gestation+4<=40);
   const timely=eligible.filter(t=>t.gestationalRelease<t.gestation+4);
   assert.equal(eligible.length,48);
   const cases=score.caseStarts.find(s=>s.surge===surge).cases;
   assert.deepEqual(cases.map(c=>c.name),report.people.map(p=>p.name));
   for(const [person,c] of cases.entries()){
     assert.equal(c.timely,timely.filter(t=>t.person===person).length);
     assert.deepEqual(c.reports,eligible.filter(t=>t.person===person).map(t=>({
       metric:t.metric,visit:t.gestation,release:t.processed+2-t.submitted+t.gestation,next:t.gestation+4
     })));
   }
   assert.equal(timely.length,capacity===10?10:0);
   assert.deepEqual(score.starts.find(s=>s.surge===surge),{surge,eligible:48,timely:timely.length});
   if(surge===0)console.log(capacity,surge,q.carry,timely.length,delayed[0][1].updated,queued[0][1].updated);
 }
}

// Isolate the fourth priority from the correlations in the hospital fixture.
const {compare}=require("../src/allocation_advance");
const low={both:7,always:["A"],readings:24,followup:{minimum:0},plan:{total:12},totalAccess:700};
const high={...low,followup:{minimum:10},plan:{total:14}};
assert.ok(compare(high,low)<0);
assert.ok(compare(low,high)>0);
for(const loss of [{both:6},{always:[]},{readings:23},{followup:{minimum:0}}])
 assert.ok(compare({...high,...loss},low)>0);
