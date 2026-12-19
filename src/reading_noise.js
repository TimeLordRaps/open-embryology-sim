"use strict";
// Single-reading measurement noise implied by a published scan-rescan study.
//
// Source: Sarris I et al. Intra- and interobserver variability in fetal ultrasound
// measurements. Ultrasound Obstet Gynecol 2012;39:266-73. doi:10.1002/uog.10082.
// 175 scans of 140 fetuses at 14-41 weeks; for each fetus a pair of observers
// independently took a duplicate set of seven standard measurements. Bland-Altman
// 95% limits of agreement for the difference between two readings, given in the
// abstract both as a percentage of fetal size and as a Z-score. The abstract does not
// say what the percentage is of, or which reference its Z-scores used. In millimetres the
// limits widened with gestation; as a percentage or a Z-score they stayed roughly
// constant, which is what lets one number per measurement cover 14-41 weeks.
//
// Conversion. If two readings of the same fetus each carry an independent error with
// standard deviation s, their difference has standard deviation s*sqrt(2), and its 95%
// limits of agreement are +-1.96*sqrt(2)*s. So s = limit / (1.96*sqrt(2)) = limit/2.772.
// That assumes equal, independent, roughly normal errors for the two readings and no
// mean difference between them, which the abstract does not report; any steady offset
// between two observers is folded into the different-observer SD.
//
// What this measures: repeatability within one session, with no true size to compare
// against. Error that both readings of a session share (fetal position, maternal build,
// machine, a sonographer's steady offset) cannot show up in it. individual_growth.js's
// readingNoise is the SD of a reading's error against the true size at visits weeks
// apart, which includes those parts. So these values are a lower bound on that SD:
// same units, narrower quantity.
//
// Two routes to millimetres, which need not agree exactly:
//  - percent: limit% x the INTERGROWTH-21st median at that week (reference_data.js).
//    The paper's percentages use each fetus's own size; the median stands in for it.
//  - zscore: Z-limit x the INTERGROWTH-21st SD at that week (intergrowth_size.js).
//    The abstract does not name the reference its Z-scores used, and the study predates
//    the 2014 standard behind intergrowth_size.js, so this route is a rough cross-check
//    that mixes two references, not a second measurement.
const fs=require("node:fs");
const growthReference=new Function(fs.readFileSync(require.resolve("./reference_data.js"),"utf8")+";return growthReference")();
const {sizeEquations}=require("./intergrowth_size.js");

const METRICS=["Head Circumference","Abdominal Circumference","Femur Length"];
const sarrisLimits={
 "Head Circumference":{percent:{same:3.0,different:4.9},zscore:{same:0.67,different:0.99}},
 "Abdominal Circumference":{percent:{same:5.3,different:8.8},zscore:{same:0.90,different:1.35}},
 "Femur Length":{percent:{same:6.6,different:11.1},zscore:{same:0.94,different:1.43}}
};
const PAIR_FACTOR=1.96*Math.SQRT2;
// The study scanned 14-41 weeks; the size reference here stops at 40+0.
const WEEKS={first:14,last:40};
// individual_growth.js accepts reading-noise SDs from 0.5 to 10 mm.
const MODEL_RANGE={low:.5,high:10};

function check(metric,week,observer,route){
 if(!Object.hasOwn(sarrisLimits,metric))throw RangeError("Unknown metric");
 if(!["same","different"].includes(observer))throw RangeError("Observer must be same or different");
 if(!["percent","zscore"].includes(route))throw RangeError("Route must be percent or zscore");
 if(!Number.isInteger(week)||week<WEEKS.first||week>WEEKS.last)throw RangeError("Week outside 14 to 40");
}
function median(metric,week){
 return growthReference[metric].rows.find(r=>r[0]===week)[2];
}
// Standard deviation of one reading, in millimetres.
function readingSD(metric,week,observer="same",route="percent"){
 check(metric,week,observer,route);
 const limit=sarrisLimits[metric][route][observer];
 const scale=route==="percent"?median(metric,week)/100:sizeEquations[metric].sd(week);
 return limit*scale/PAIR_FACTOR;
}
// [HC, AC, FL] in millimetres, the order individual_growth.js uses for readingNoise.
function readingNoisePreset(week,observer="same",route="percent"){
 const values=METRICS.map(m=>readingSD(m,week,observer,route));
 return {week,observer,route,values,
   withinModel:values.every(v=>v>=MODEL_RANGE.low&&v<=MODEL_RANGE.high)};
}
// Where a fixed assumed SD sits against the measured band for each metric and week.
// band.low is the same-observer SD, band.high the different-observer SD, each the
// smaller and larger of the two routes, so the band carries the route disagreement.
function compareNoise(sd,weeks=[14,18,20,24,28,32,36,40]){
 if(!Number.isFinite(sd)||sd<=0)throw RangeError("SD must be positive");
 return weeks.flatMap(week=>METRICS.map(metric=>{
   const same=["percent","zscore"].map(r=>readingSD(metric,week,"same",r));
   const different=["percent","zscore"].map(r=>readingSD(metric,week,"different",r));
   const low=Math.min(...same),high=Math.max(...different);
   return {metric,week,sd,low,high,ratioToHigh:sd/high,
     position:sd<low?"below":sd>high?"above":"within"};
 }));
}
module.exports={METRICS,sarrisLimits,PAIR_FACTOR,WEEKS,MODEL_RANGE,readingSD,readingNoisePreset,compareNoise};
