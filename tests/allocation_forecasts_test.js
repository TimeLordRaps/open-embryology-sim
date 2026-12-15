"use strict";
const assert=require("node:assert/strict");
const {setup}=require("../src/cohort_calibration");
const {trajectory,attachForecasts}=require("../src/allocation_forecasts");
const {report}=setup();
const person=report.people[0],study=report.schedules[0].results[0].study;
const dates=[2,4,5,6,7,null];
const full=trajectory(study,person,dates);
assert.deepEqual(full.revisions.map(r=>r.week),[4,5,6,7]);
for(const r of full.revisions){
 const clipped=dates.map(w=>w!==null&&w<=r.week?w:null);
 const withoutFuture=trajectory(study,person,clipped);
 assert.deepEqual(r,withoutFuture.revisions.at(-1));
 assert.equal(r.readings.filter(Number.isFinite).length,clipped.filter(Number.isInteger).length);
 assert.ok(r.forecast.every(m=>m.low<=m.mean&&m.mean<=m.high));
}
const weeks=Array.from({length:8},(_,week)=>({week,tickets:week===3?[0]:week===6?[1]:[]}));
const observed={outcomes:[{weeks},{weeks}]};
attachForecasts(report,observed,2);
assert.equal(observed.paths.length,8);
assert.deepEqual(observed.outcomes[0].paths,observed.outcomes[1].paths);
const path=observed.paths[0];
assert.deepEqual(path.releases,[5,null,null,null,null,null]);
assert.deepEqual(path.revisions.map(r=>r.week),[4,5]);
assert.ok(path.revisions[0].readings.every(v=>v===null));
assert.ok(Number.isFinite(path.revisions[1].readings[0]));
assert.notDeepEqual(path.revisions[0].forecast,path.revisions[1].forecast);
assert.throws(()=>attachForecasts(report,{outcomes:[{weeks:[{week:0,tickets:[0,0]}]}]},0),/Invalid weekly ticket/);
console.log("Four future-report removal comparisons, delayed release, late exclusion and path reuse passed");
