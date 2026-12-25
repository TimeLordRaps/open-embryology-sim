"use strict";
const assert=require("node:assert/strict");
const {search}=require("../src/allocation_steps");
const {setup}=require("../src/cohort_calibration");
const {replayReservations,reviewAccess}=require("../src/shared_pregnancies");
for(const w of [{extra:-1},{extra:51},{duration:5},{pause:-5},{surge:8},{duration:0.5}])
 assert.throws(()=>search(4,2,undefined,w),RangeError);
const {report,data,paid,schedule}=setup();
function replay(extra,duration,surge,pause){
 const r=replayReservations(report,data,{...paid,extra,duration},{...schedule,labLag:4,scanLag:2},
   {scan:4,laboratory:1,backup:0,credits:10});
 const rows=reviewAccess(r,{surge,pause}).sort((a,b)=>a.person-b.person);
 return {scan:rows.map(a=>a.interrupted),blood:rows.map(a=>a.bloodAfter)};
}
const ordinary=replay(0,0,0,0);
assert.deepEqual(ordinary,replay(0,0,7,-4));
assert.deepEqual(ordinary,replay(50,4,7,7));
const early=replay(50,4,0,0),late=replay(50,4,7,0);
assert.deepEqual(early.blood,late.blood);
assert.deepEqual(late.scan,ordinary.scan);
assert.equal(early.scan.reduce((a,b)=>a+b),0);
assert.equal(late.scan.reduce((a,b)=>a+b),15);
assert.equal(early.blood.filter(Boolean).length,4);
assert.equal(ordinary.blood.filter(Boolean).length,7);
console.log("Fixed pause, separate surge timing, disabled events and invalid inputs passed");
