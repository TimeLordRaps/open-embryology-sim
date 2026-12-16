"use strict";
// Offline check of the repeat-scan limits in src/repeat.js against the published
// INTERGROWTH-21st quality-control study: Sarris et al., "Intra- and interobserver
// variability in fetal ultrasound measurements", Ultrasound Obstet Gynecol
// 2012;39:266-73 (doi:10.1002/uog.10082, PubMed 22535628). Its abstract gives the
// 95% limits of agreement for differences between two readings, in percent:
//   intraobserver: HC ± 3.0%, AC ± 5.3%, FL ± 6.6%
//   interobserver: HC ± 4.9%, AC ± 8.8%, FL ± 11.1%
const assert=require("node:assert/strict");
const {repeatExperiment}=require("../src/repeat.js");

const PUBLISHED={
 "Head Circumference":{same:3.0,different:4.9},
 "Abdominal Circumference":{same:5.3,different:8.8},
 "Femur Length":{same:6.6,different:11.1}
};
// A full-limit repeat (setting 1) shifts a reading by exactly the published percentage,
// and the limit is a pairwise difference, so it is never halved or doubled here.
for(const [metric,limits] of Object.entries(PUBLISHED)){
 for(const [observer,percent] of Object.entries(limits)){
  for(const setting of [1,-1,0.5]){
   const history=[{week:20,observed:200},{week:26,observed:250}];
   const result=repeatExperiment(metric,history,observer,{26:setting});
   const {shift}=result.scans.find(s=>s.week===26);
   assert.ok(Math.abs(shift-250*setting*percent/100)<1e-12,`${metric} ${observer} ${setting}`);
  }
 }
}
// Interobserver limits are wider than intraobserver ones for every measurement, as published.
for(const limits of Object.values(PUBLISHED))assert.ok(limits.different>limits.same);
console.log("repeat.js limits match Sarris et al. 2012 (6 published limits)");
