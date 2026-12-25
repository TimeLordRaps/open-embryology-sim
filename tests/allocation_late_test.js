"use strict";
const assert=require("node:assert/strict");
const {lateReports}=require("../src/allocation_forecasts");
const {scannerStudy}=require("../src/scanner_cohort");
const {report}=require("../src/cohort_calibration").setup();
const person=report.people[0],study=report.schedules[0].results[0].study;
const values=scannerStudy({...study.inputs,reportWeeks:undefined}).example.revisions.at(-1).visible;
const run=(dates,v=values)=>lateReports(study,person,dates,7,v).visits;
const dates=[6,8,10,15,17,19];
const visits=run(dates);
assert.deepEqual(visits.map(v=>v.used.length),[1,3,4,6]);
assert.deepEqual(visits[0].updated,visits[0].frozen);
const changed=structuredClone(values);
changed[0][1]+=10;
const revised=run(dates,changed);
assert.deepEqual(revised[0],visits[0]);
assert.notDeepEqual(revised[1].updated,visits[1].updated);
const held=run([6,21,22,23,24,25]);
const immediate=run([0,0,0,4,4,4]);
for(const [i,v] of visits.entries()){
 assert.deepEqual(v.frozen,held[i].updated);
 assert.deepEqual(v.added,v.used.filter(j=>dates[j]>7));
 assert.deepEqual(immediate[i].updated,immediate[i].frozen);
}
assert.deepEqual(visits.at(-1).updated,immediate.at(-1).updated);
assert.throws(()=>run([6,8,10,3,17,19]),RangeError);
console.log("Same-week concealment, delayed inclusion, future exclusion and full recovery passed");
