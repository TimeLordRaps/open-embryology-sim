"use strict";
// INTERGROWTH-21st international fetal size standards, 14+0 to 40+0 exact weeks.
// Papageorghiou AT et al. International standards for fetal growth based on serial
// ultrasound measurements: the Fetal Growth Longitudinal Study of the INTERGROWTH-21st
// Project. Lancet 2014;384:869-79. doi:10.1016/S0140-6736(14)61490-2. Table 2:
// "Equations for the estimation of the mean and SD (in mm) of each fetal biometry
// measurement according to exact gestational age (in weeks)". All logs are natural.
// Coefficients are copied digit for digit. The repository bundles no centile table:
// src/reference_data.js computes the 10th/50th/90th centiles from these equations,
// and the official Oxford tables (reuse terms UNKNOWN) are compared with them only
// when a user fetches them into the gitignored data/ folder (fetch_sources.py,
// tests/intergrowth_tables_test.py).
// These describe a population of healthy, well-nourished pregnancies. They are a
// reference for synthetic scenarios here, not a clinical tool.
const L=Math.log;
const sizeEquations={
 "Head Circumference":{
   mean:t=>-28.2849+1.69267*t**2-0.397485*t**2*L(t),
   sd:t=>1.98735+0.0136772*t**3-0.00726264*t**3*L(t)+0.000976253*t**3*L(t)**2},
 "Biparietal Diameter":{
   mean:t=>5.60878+0.158369*t**2-0.00256379*t**3,
   sd:t=>Math.exp(0.101242+0.00150557*t**3-0.000771535*t**3*L(t)+0.0000999638*t**3*L(t)**2)},
 "Occipitofrontal Diameter":{
   mean:t=>-12.4097+0.626342*t**2-0.148075*t**2*L(t),
   sd:t=>Math.exp(-0.880034+0.0631165*t**2-0.0317136*t**2*L(t)+0.00408302*t**2*L(t)**2)},
 "Abdominal Circumference":{
   mean:t=>-81.3243+11.6772*t-0.000561865*t**3,
   sd:t=>-4.36302+0.121445*t**2-0.0130256*t**3+0.00282143*t**3*L(t)},
 "Femur Length":{
   mean:t=>-39.9616+4.32298*t-0.0380156*t**2,
   sd:t=>Math.exp(0.605843-42.0014*t**-2+0.00000917972*t**3)}
};
const sizeRange=[14,40];
// Standard normal quantiles for the centiles the published tables list.
const centileZ={3:-1.880793608151251,5:-1.6448536269514722,10:-1.2815515655446004,50:0,
 90:1.2815515655446004,95:1.6448536269514722,97:1.880793608151251};

function equation(metric,week){
 const e=sizeEquations[metric];
 if(!e)throw RangeError("Unknown measurement "+metric);
 if(!Number.isFinite(week)||week<sizeRange[0]||week>sizeRange[1])
   throw RangeError("Gestational age outside 14 to 40 exact weeks");
 return e;
}
// Mean and standard deviation in millimetres at an exact gestational age in weeks.
function sizeMoments(metric,week){
 const e=equation(metric,week),mean=e.mean(week),sd=e.sd(week);
 if(!(sd>0)||!Number.isFinite(mean))throw RangeError("Equation undefined at this age");
 return {mean,sd};
}
function sizeCentile(metric,week,centile){
 // Own keys only: `in` also accepted "toString", "__proto__", "valueOf" and
 // "constructor", which then produced NaN instead of an error.
 if((typeof centile!=="number"&&typeof centile!=="string")||!Object.hasOwn(centileZ,centile))throw RangeError("Centile must be one of "+Object.keys(centileZ).join(", "));
 const {mean,sd}=sizeMoments(metric,week);
 return mean+centileZ[centile]*sd;
}
// A z-score this far out is far more likely a units slip (centimetres typed as
// millimetres, or the reverse) than a measurement; refuse it rather than report it.
const sizeZLimit=6;
// Measurement in millimetres -> z-score against the standard at that age.
function sizeZ(metric,week,millimetres){
 if(!Number.isFinite(millimetres)||millimetres<=0)throw RangeError("Measurement must be positive millimetres");
 const {mean,sd}=sizeMoments(metric,week);
 const z=(millimetres-mean)/sd;
 if(Math.abs(z)>sizeZLimit)throw RangeError(`${metric} of ${millimetres} mm at ${week} weeks is ${z.toFixed(1)} SD from the standard (beyond ±${sizeZLimit}); check the units (millimetres, not centimetres) and the gestational age`);
 return z;
}
// Compare a [week, p10, p50, p90] table with the equations. Returns the largest
// absolute difference in millimetres and where it occurred. An empty table, or a
// cell that is not a finite number, is refused: either used to report a difference
// of 0 (NaN fails every > test), which read as perfect agreement.
function compareTable(metric,rows){
 if(!Array.isArray(rows)||rows.length===0)throw RangeError("Expected a non-empty table of [week, 10th, 50th, 90th] rows");
 let worst={difference:0};
 for(const row of rows){
   if(!Array.isArray(row)||row.length!==4)throw RangeError("Expected [week, 10th, 50th, 90th] rows");
   if(!row.every(v=>typeof v==="number"&&Number.isFinite(v)))throw RangeError("Table row has a missing or non-numeric value: "+JSON.stringify(row));
   const [week,...values]=row;
   [10,50,90].forEach((c,i)=>{
     const expected=sizeCentile(metric,week,c),difference=Math.abs(values[i]-expected);
     if(!Number.isFinite(difference))throw RangeError("Comparison undefined at week "+week);
     if(difference>worst.difference)worst={difference,week,centile:c,table:values[i],equation:expected};
   });
 }
 return worst;
}
// Ramanujan's second approximation to an ellipse perimeter from its two diameters.
function ellipsePerimeter(major,minor){
 for(const d of [major,minor])
   if(typeof d!=="number"||!Number.isFinite(d)||!(d>0))
     throw RangeError("Ellipse diameters must be finite positive numbers");
 const a=major/2,b=minor/2,h=((a-b)/(a+b))**2;
 return Math.PI*(a+b)*(1+3*h/(10+Math.sqrt(4-3*h)));
}
if(typeof module!=="undefined")
 module.exports={sizeEquations,sizeRange,centileZ,sizeZLimit,sizeMoments,sizeCentile,sizeZ,compareTable,ellipsePerimeter};
