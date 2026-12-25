"use strict";
// src/crl_dating.js against Table 2 of its paper (Papageorghiou et al., Ultrasound Obstet
// Gynecol 2014;44:641-8): CRL in mm, mean and SD of all scans in each completed week 9-13.
// The paper is CC BY-NC-ND 4.0, so the table's values are not in this repository: type
// them from the paper into data/transcribed/crl_table2.json and run
// python -B build_local_data.py (docs/obtaining_data.md). Without data/derived/crl_table2.js
// this test is a SKIP ("not supplied"). Each check is also run on equations with one
// coefficient changed, to show which copying slips it would catch.
const assert=require("node:assert/strict");
const {coefficients,build}=require("./_crl_coefficients");
const TABLE2=require("../src/derived").loadDerived("crl_table2.js").rows;
assert.equal(JSON.stringify(TABLE2.map(r=>r[0])),"[9,10,11,12,13]","Table 2 rows are completed weeks 9 to 13");

// Equation values averaged over the seven days of a week, so they describe the same
// scans as the table. Assumes scans are spread evenly through the week.
function weekly(eq,week){
 let mean=0,sd=0;
 for(let d=0;d<7;d++){mean+=eq.meanCrl(7*week+d)/7;sd+=eq.sdCrl(7*week+d)/7}
 return {mean,sd};
}
// 1. Mean: each weekly average lies within 0.22 table SDs of the table mean. At
// the pinned values the largest gap is 0.205 SD (week 9, 1.0 mm).
const MEAN_TOLERANCE=0.22;
function meanGap(eq){
 return Math.max(...TABLE2.map(([w,m,s])=>Math.abs(weekly(eq,w).mean-m)/s));
}
// 2. SD: the fitted SD is the spread at one exact age, while a table SD also holds
// the growth across the seven days of the week, so the fitted SD must be smaller,
// but not much: it is 81.5% to 96.6% of the table SD here. Bounds 0.8 to 1.0.
function sdRatios(eq){return TABLE2.map(([w,,s])=>weekly(eq,w).sd/s)}
function sdOk(eq){return sdRatios(eq).every(r=>r>=0.8&&r<=1.0)}
// 3 and 4 as in tests/crl_dating_test.js: the two SD equations agree within 10%, and
// the size and dating equations invert within 0.75 days.
function sdDisagreement(eq){
 let worst=0;
 for(let d=59;d<=105;d++){
   const c=eq.meanCrl(d);
   if(c<15||c>95)continue;
   worst=Math.max(worst,Math.abs(eq.sdGa(c)/(eq.sdCrl(d)/eq.slope(d))-1));
 }
 return worst;
}
function roundTrip(eq){
 let worst=0;
 for(let d=58;d<=105;d+=0.25){
   const c=eq.meanCrl(d);
   if(c<15||c>95)continue;
   worst=Math.max(worst,Math.abs(eq.meanGa(c)-d));
 }
 return worst;
}
function failures(eq){
 const out=[];
 if(meanGap(eq)>MEAN_TOLERANCE)out.push("mean");
 if(!sdOk(eq))out.push("sd");
 if(sdDisagreement(eq)>0.10)out.push("sd agreement");
 if(roundTrip(eq)>0.75)out.push("round trip");
 return out;
}
const reference=build(coefficients);
assert.deepEqual(failures(reference),[],"published equations fail: "+failures(reference).join(", "));
const gap=meanGap(reference),ratios=sdRatios(reference);
assert.ok(gap>0.20&&gap<0.21,"largest Table 2 gap moved: "+gap);

// Which one-coefficient slips the checks catch. Measured, not assumed: a slip of
// 1% either way in any term of the mean CRL equation fails check 1 or 4, and 2%
// either way in any term of the dating equation fails check 4. The SD equations are
// pinned only loosely, because a table SD mixes in growth within the week: 2% upward
// in either SD intercept, 1% downward or 5% upward in the CRL SD slope are caught.
// Downward slips in the SD intercepts and any slip up to 5% in the slope of the
// dating SD are NOT caught; those two coefficients rest on the copy alone.
const PINNED={
 "meanCrl[0]":[0.01,-0.01],"meanCrl[1]":[0.01,-0.01],"meanCrl[2]":[0.01,-0.01],
 "meanGa[0]":[0.02,-0.02],"meanGa[1]":[0.02,-0.02],"meanGa[2]":[0.02,-0.02],
 "sdCrl[0]":[0.02],"sdCrl[1]":[0.05,-0.01],"sdGa[0]":[0.02]};
let slips=0;
for(const [label,changes] of Object.entries(PINNED)){
 const [,name,index]=label.match(/(\w+)\[(\d)\]/);
 for(const change of changes){
   const k=JSON.parse(JSON.stringify(coefficients));
   k[name][index]*=1+change;
   assert.ok(failures(build(k)).length>0,`${label} changed by ${change*100}% is not caught`);
   slips++;
 }
}
console.log("crl_table2_test passed: Table 2 gap",gap.toFixed(3),"SD; SD ratio",Math.min(...ratios).toFixed(3),"to",
 Math.max(...ratios).toFixed(3)+";",slips,"slips caught");
