"use strict";
const assert=require("node:assert/strict");
const {screen}=require("../src/allocation_abstain");
const {profileReport,referenceTable}=require("../src/allocation_staffing");
const {evaluateOffset}=require("../src/allocation_holdout");
const {report}=require("../src/cohort_calibration").setup();
const data=require("../fixtures/allocation_abstain.json");
const zeros=[0,0,0];
for(const [input,status] of [[[3,5,1],"UNFLAGGED"],[[-4,1,-9],"UNKNOWN"],[[0,0,8],"UNFLAGGED"],[[NaN,0,0],"UNKNOWN"],[Array(3),"UNKNOWN"],[null,"UNKNOWN"]]){
 assert.equal(screen(zeros,input).status,status);
}
const profiles=Object.fromEntries(["earlier","later"].map(key=>{
 const p=profileReport(report,key);
 p.people.length=p.schedules[0].results.length=1;
 return [key,p];
}));
for(const block of data.blocks){
 const replay=evaluateOffset(profiles,referenceTable(),block,data.vectors);
 for(const trial of replay.trials){
   const record=trial.records[0];
   for(const scan of trial.records[0].scans){
     const saved=data.rows.find(r=>r.block===block&&r.batch===trial.batch&&r.slot===0&&String(r.offset)===String(scan.offset));
     assert.equal(record.checkSeed,saved.checkSeed);
     assert.equal(scan.trajectory.buffered.hits,saved.hits);
     const observed=record.readings[1].map((x,j)=>x+scan.offset[j]);
     assert.deepEqual(screen(record.predicted,observed),saved.decision);
   }
 }
}
console.log("Screen boundaries and 100 replayed case-shift pairs passed");
