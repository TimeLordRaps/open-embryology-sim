"use strict";
const assert=require("node:assert/strict");
const {setup}=require("../src/cohort_calibration");
const {priceReservations,replayReservations,replayDeadline,reviewAccess}=require("../src/shared_pregnancies");
const {report,data,paid,schedule}=setup();
const selection={...schedule,choice:1,scanLag:2,labLag:4};
const defaults={scan:6,laboratory:2,backup:0,credits:16};
const original=replayDeadline(report,data,paid,selection);
const explicit=replayReservations(report,data,paid,selection,defaults);
for(const key of ["scans","labs","cases"])assert.deepEqual(explicit[key],original[key]);
for(const invalid of [{scan:3},{scan:11},{laboratory:0},{backup:-1},{backup:3},{credits:14},{credits:31},{scan:6.5},{credits:NaN}]){
 assert.throws(()=>priceReservations({...defaults,...invalid}),RangeError);
}
for(const [laboratory,backup,blood] of [[1,0,6],[1,1,7],[2,0,7],[2,1,7]]){
 const replay=replayReservations(report,data,paid,selection,{scan:8,laboratory,backup,credits:20});
 const a=reviewAccess(replay,{surge:0,pause:0});
 assert.equal(a.filter(c=>c.bloodAfter).length,blood);
 assert.equal(a.reduce((n,c)=>n+c.interrupted,0),22);
 assert.equal(replay.plan.total,17+laboratory+backup);
 assert.equal(replay.plan.remaining,20-replay.plan.total);
}
console.log("Default queue parity, invalid reservations, laboratory and standby effects passed");
