"use strict";
const assert=require("node:assert/strict");
const {setup}=require("../src/cohort_calibration");
const {replayReservations}=require("../src/shared_pregnancies");
const {catalogOrder}=require("../src/allocation_weekly");
const {continueScans,skippedChoices,subsetQueue}=require("../src/allocation_continuation");
const {compare}=require("../src/allocation_advance");
const {report,data,paid,schedule}=setup();
const order=schedule.order;
const tickets=data.schedules.find(s=>s.name===order).tickets;
let skipped=0,partial=0,checked=0,improved=0;
for(let scan=4;scan<=10;scan++)for(const extra of [0,17,50])for(const lag of [0,1,2,3,4,6]){
 const replay=replayReservations(report,data,{...paid,extra},{...schedule,scanLag:lag,labLag:1},
   {scan,laboratory:2,backup:0,credits:30});
 for(const [surge,batches] of catalogOrder(replay,tickets,lag).bySurge){
   const weeks=batches.map((tickets,week)=>({week,tickets}));
   const run=balance=>continueScans(report,data,replay.plan,{weeks,surge,order},extra,lag,balance);
   const a=run(false),b=run(true);
   assert.deepEqual(a.ledger,b.ledger);
   const slots=q=>q.cases.flat(2).map(t=>[t.submitted,t.processed,t.release]).sort();
   assert.deepEqual(slots(a),slots(b));
   const counts=q=>q.cases.map(visits=>visits.slice(0,-1).flat().filter(t=>t.release<t.submitted+4).length);
   const shares=q=>counts(q).map((n,i)=>n/(3*(q.cases[i].length-1))).sort((x,y)=>x-y);
   if(b.swaps.length){
     const repeated={swaps:[b.swaps[0],b.swaps[0]]};
     assert.equal(subsetQueue(a,repeated,[2]),null);
     const choices=skippedChoices(new Map([["q",a]]),new Map([["q",b]]),b.swaps.length);
     for(const {positions,queues:{q}} of choices){
       assert.deepEqual(q.swaps,positions.map(i=>b.swaps[i-1]));
       assert.deepEqual(slots(q),slots(a));
       assert.equal(counts(q).reduce((x,y)=>x+y),counts(a).reduce((x,y)=>x+y));
       const first=shares(q).findIndex((x,i)=>x!==shares(a)[i]);
       assert.ok(first>=0&&shares(q)[first]>shares(a)[first]);
       for(const [i,row] of q.cases.entries())assert.deepEqual(row.at(-1),a.cases[i].at(-1));
       skipped++;
     }
   }
   let previous=shares(a);
   for(let cap=1;cap<b.swaps.length;cap++){
     const q=continueScans(report,data,replay.plan,{weeks,surge,order},extra,lag,true,cap);
     assert.deepEqual(q.swaps,b.swaps.slice(0,cap));
     assert.deepEqual(q.ledger,a.ledger);
     assert.deepEqual(slots(q),slots(a));
     assert.equal(counts(q).reduce((x,y)=>x+y),counts(a).reduce((x,y)=>x+y));
     const next=shares(q),first=next.findIndex((n,i)=>n!==previous[i]);
     assert.ok(first>=0&&next[first]>previous[first]);
     previous=next;
     partial++;
   }
   const before=shares(a),after=shares(b);
   const diff=after.findIndex((n,i)=>n!==before[i]);
   assert.ok(diff<0||after[diff]>before[diff]);
   if(after[0]>before[0])improved++;
   assert.equal(counts(a).reduce((x,y)=>x+y),counts(b).reduce((x,y)=>x+y));
   for(const [i,row] of b.cases.entries()){
     assert.deepEqual(row.at(-1),a.cases[i].at(-1));
     for(const t of row.flat()){
       assert.equal(t.release,t.processed+lag);
       assert.equal(t.gestationalRelease,t.gestation+t.release-t.submitted);
     }
   }
   checked++;
 }
}
assert.ok(improved>0);
const base={both:7,always:["x"],readings:18,totalAccess:100,plan:{total:14},followup:{minimum:20,floor:{timely:4,eligible:9}}};
const other={...base,followup:{minimum:19,floor:{timely:3,eligible:6}}};
assert.ok(compare(other,base,"fair")<0);
assert.ok(compare(other,base,"followup")>0);
assert.ok(compare({...other,both:6},base,"fair")>0);
assert.ok(partial>0);
assert.ok(skipped>0);
console.log({checked,improved,partial,skipped});

