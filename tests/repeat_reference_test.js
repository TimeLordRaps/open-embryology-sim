"use strict";
// Offline check of the repeat-scan limits that src/repeat.js reads from the user's transcription of
// the published INTERGROWTH-21st quality-control study: Sarris et al., "Intra- and interobserver
// variability in fetal ultrasound measurements", Ultrasound Obstet Gynecol 2012;39:266-73
// (doi:10.1002/uog.10082, PubMed 22535628), 95% limits of agreement for differences between two
// readings, in percent. The journal's reuse terms are unknown, so the six values are not in this
// repository: data/derived/sarris_limits.js (docs/obtaining_data.md) is pinned by SHA-256 in
// src/derived_registry.js, so a transcription that differs from the publication is refused when
// loaded. Without the file this test is a SKIP.
const assert=require("node:assert/strict");
const {repeatExperiment}=require("../src/repeat.js");
const PUBLISHED=require("../src/derived").loadDerived("sarris_limits.js");

assert.deepEqual(Object.keys(PUBLISHED).sort(),["Abdominal Circumference","Femur Length","Head Circumference"]);
// A full-limit repeat (setting 1) shifts a reading by exactly the published percentage,
// and the limit is a pairwise difference, so it is never halved or doubled here.
for(const [metric,limits] of Object.entries(PUBLISHED)){
 assert.deepEqual(Object.keys(limits).sort(),["different","same"]);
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
console.log("repeat.js limits match the pinned transcription of Sarris et al. 2012 (6 published limits)");
