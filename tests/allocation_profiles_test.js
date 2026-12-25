"use strict";
const assert=require("node:assert/strict");
const {profileReport}=require("../src/allocation_staffing");
const {measurements}=require("../src/growth");
// Starting sizes are recomputed here from the INTERGROWTH-21st equations, independently
// of src/reference_data.js (which bundles no published table).
const {sizeCentile}=require("../src/intergrowth_size");
const people=Array.from({length:8},(_,i)=>({name:String(i),anchor:{week:16+i%7},start:i}));
const results=people.map((p,i)=>({study:{inputs:{step:4,seed:i,anchor:p.anchor}}}));
const report={people,schedules:[{results}]};
const snapshot=structuredClone(report);
assert.throws(()=>profileReport(report,"unknown"),RangeError);
for(const group of ["sizes","earlier","later"]){
 const changed=profileReport(report,group);
 changed.people.forEach((p,i)=>{
   const week=group==="sizes"?people[i].anchor.week:[16,17,18,19][i%4]+(group==="later"?4:0);
   const column=[2,3,1][i%3];
   assert.equal(p.percentile,[50,90,10][i%3]);
   assert.equal(p.start,i);
   assert.equal(p.first,week+4);
   assert.deepEqual(p.anchor,{week,sizes:measurements.map(m=>sizeCentile(m,week,[10,50,90][column-1]))});
   const study=changed.schedules[0].results[i].study;
   assert.deepEqual(study.inputs.anchor,p.anchor);
   assert.equal(study.inputs.seed,i);
   assert.deepEqual(study.weeks,[week+4,week+8,week+12]);
 });
}
assert.deepEqual(report,snapshot);
console.log("24 synthetic anchors matched equation centiles and visit schedules");
const {baselineSamples}=require("../src/allocation_ensemble");
const cohort=require("../src/cohort_calibration").setup().report;
const rotated=profileReport(cohort,"sizes");
const {scannerStudy}=require("../src/scanner_cohort");
let checked=0;
for(const [i,result] of cohort.schedules[0].results.entries()){
 const {inputs,weeks}=result.study;
 function generate(anchor){
   const params={...inputs,anchor};
   const readings=scannerStudy(params).example.revisions.at(-1).visible;
   return baselineSamples(params,weeks,readings,64);
 }
 const original=generate(inputs.anchor),alternative=generate(rotated.people[i].anchor);
 const worlds=original.worlds(),others=alternative.worlds();
 assert.equal(worlds.length,22);
 for(const [k,w] of worlds.entries()){
   assert.equal(w.id,others[k].id);
   w.truth.forEach((visit,t)=>visit.forEach((values,j)=>{
     const offset=rotated.people[i].anchor.sizes[j]-inputs.anchor.sizes[j];
     assert.notEqual(offset,0);
     values.forEach((x,d)=>{
       assert.ok(Math.abs(others[k].truth[t][j][d]-x-offset)<1e-9);
       checked++;
     });
   }));
 }
}
console.log("Matched trajectory values across 22 settings",checked);
