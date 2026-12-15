"use strict";
const assert=require("node:assert/strict");
const {thirdQueue}=require("../src/allocation_third_queue");
const access={reachable:c=>c===2,attendance:()=>.5};
function exercise(minutes){
 const meter={contacts:0,limited:0};
 const step=thirdQueue(access,()=>.9,minutes,meter);
 for(let day=1;day<=2;day++)step(day,[1,2,2].map((cohort,i)=>({day,cohort,planned:i+1,accepted:false})),0,false);
 const offers=step(3,[],2,false);
 return [meter.contacts,offers.length,meter.limited,step(4,[],2,false).length];
}
assert.throws(()=>exercise(-1),RangeError);
assert.deepEqual(exercise(19),[0,0,1,0]);
assert.deepEqual(exercise(20),[1,0,1,0]);
assert.deepEqual(exercise(24),[1,0,1,0]);
assert.deepEqual(exercise(25),[2,1,1,1]);
assert.deepEqual(exercise(45),[3,2,0,0]);
console.log("Contact cost, reservation, daily reset and missed offers passed");
const rows=require("../fixtures/allocation_staff_minutes.json");
assert.equal(rows.length,2016);
for(const d of [0,28,14,7])for(const b of [20,40,80,Infinity]){
 const sum=[0,0,0,0,0,0,0];
 for(const row of rows){
   const s=row.stats[d][b],u=row.stats[d].Infinity;
   const minutes=5*s.contacts+15*s.offers;
   assert(minutes<=b*120*row.n&&s.limited<=120*row.n);
   assert(s.contacts>=s.offers&&s.offers>=s.gains[0]+s.gains[1]);
   assert.equal(s.gains[0]+s.gains[1]-u.gains[0]-u.gains[1],s.new-s.lost);
   [s.contacts,s.offers,minutes,s.gains[0]+s.gains[1],s.new,s.lost,s.limited].forEach((v,i)=>sum[i]+=v);
 }
 console.log(d,b,JSON.stringify(sum));
}
