"use strict";
// Offline cross-check of src/velocity.js against the published INTERGROWTH-21st
// fetal growth velocity standards: Ohuma et al., "Fetal growth velocity standards
// from the Fetal Growth Longitudinal Study of the INTERGROWTH-21st Project",
// Am J Obstet Gynecol 2021;224:208.e1-18 (doi:10.1016/j.ajog.2020.07.054, PMC7858163).
// velocity.js codes the Table 6 equations; the rows below are copied from the
// paper's printed centile tables (Table 1 head, Table 5 abdomen, Table 4 femur),
// which are an independent route to the same numbers. Velocity is in mm/week and
// gestational age is the midpoint between the two scans, as in the paper.
const assert=require("node:assert/strict");
const {velocityAt,interval}=require("../src/velocity.js");

// Centile order and z-scores as stated in the paper: 3rd, 5th, 10th, 50th, 90th, 95th, 97th.
const Z=[-1.88,-1.645,-1.28,0,1.28,1.645,1.88];

// Rows copied from the paper's printed tables, keyed by midpoint week.
const PUBLISHED={
 "Head Circumference":{decimals:2,rows:{
  16:[10.62,10.82,11.14,12.24,13.34,13.65,13.85],
  20:[10.04,10.28,10.66,11.97,13.29,13.67,13.91],
  24:[8.89,9.18,9.61,11.15,12.68,13.12,13.40],
  26:[8.08,8.39,8.86,10.50,12.14,12.61,12.91],
  28:[7.10,7.43,7.93,9.68,11.43,11.93,12.25],
  30:[5.94,6.29,6.82,8.68,10.54,11.07,11.41],
  32:[4.60,4.96,5.52,7.49,9.46,10.02,10.39],
  34:[3.05,3.44,4.03,6.11,8.19,8.78,9.16],
  36:[1.31,1.71,2.34,4.52,6.71,7.34,7.74],
  38:[-0.64,-0.22,0.44,2.73,5.03,5.68,6.11]}},
 "Abdominal Circumference":{decimals:1,rows:{
  16:[9.4,9.7,10.1,11.8,13.4,13.9,14.2],
  22:[8.1,8.5,9.0,11.0,12.9,13.5,13.8],
  28:[6.8,7.2,7.9,10.4,12.8,13.5,14.0],
  34:[5.0,5.6,6.5,9.7,13.0,13.9,14.5],
  38:[3.5,4.2,5.3,9.2,13.2,14.3,15.0]}},
 "Femur Length":{decimals:1,rows:{
  16:[2.7,2.8,2.9,3.2,3.6,3.7,3.7],
  22:[2.1,2.2,2.3,2.6,3.0,3.1,3.2],
  28:[1.6,1.6,1.8,2.2,2.6,2.7,2.8],
  34:[1.0,1.1,1.3,1.8,2.3,2.4,2.5],
  38:[0.6,0.7,0.9,1.4,2.0,2.2,2.3]}}};

// The paper's printed value for an equation value x. The head table prints two
// decimals. The abdomen and femur tables print one decimal from values that were
// first rounded to two (12.952 -> 12.95 -> 13.0), which shows as up to 0.055 mm/wk
// of difference; reproducing that two-step rounding makes the check exact.
function printed(x,decimals){
 const hundredths=Math.round(x*100);
 return decimals===2?hundredths/100:Math.round(hundredths/10)/10;
}
function mismatches(metric,decimals,rows){
 const out=[];
 for(const [week,values] of Object.entries(rows)){
  const [mean,sd]=velocityAt(metric,Number(week));
  values.forEach((value,i)=>{
   const x=mean+Z[i]*sd;
   if(Math.abs(printed(x,decimals)-value)>1e-9)out.push(`week ${week} centile ${i}: printed ${value}, equation ${x.toFixed(4)}`);
  });
 }
 return out;
}

// 1. Every printed centile is reproduced exactly from the coded equations.
// A slip in any coded coefficient, or in a copied table cell, breaks this.
let checked=0;
for(const [metric,{decimals,rows}] of Object.entries(PUBLISHED)){
 assert.deepEqual(mismatches(metric,decimals,rows),[],metric);
 checked+=7*Object.keys(rows).length;
}
assert.equal(checked,7*20);

// 2. Falsification: one printed step off in any single cell is caught.
for(const [metric,{decimals,rows}] of Object.entries(PUBLISHED)){
 for(const week of Object.keys(rows)){
  for(let i=0;i<7;i++){
   const tampered=structuredClone(rows);
   tampered[week][i]=Math.round((tampered[week][i]+10**-decimals)*100)/100;
   assert.equal(mismatches(metric,decimals,tampered).length,1,`${metric} ${week} ${i}`);
  }
 }
}
// A 2% change, up or down, in any one coded coefficient is also caught. The head
// equations are pinned to 0.1%; the one-decimal abdomen and femur tables pin their
// standard-deviation terms less tightly, which is why the bound here is 2%.
const coded=require("node:fs").readFileSync(require.resolve("../src/velocity.js"),"utf8");
const numbers=[...coded.slice(coded.indexOf("function velocityAt"),coded.indexOf("function interval")).matchAll(/\d+\.\d+/g)].map(m=>m[0]);
assert.equal(numbers.length,15); // five per measurement
for(const n of numbers)for(const factor of [0.98,1.02]){
 const altered=coded.replace(n,String(Number(n)*factor));
 const mod={exports:{}};
 new Function("module",altered)(mod);
 const caught=Object.entries(PUBLISHED).some(([metric,{decimals,rows}])=>{
  for(const [week,values] of Object.entries(rows)){
   const [mean,sd]=mod.exports.velocityAt(metric,Number(week));
   if(values.some((v,i)=>Math.abs(printed(mean+Z[i]*sd,decimals)-v)>1e-9))return true;
  }
  return false;
 });
 assert.ok(caught,`coefficient ${n} x${factor} not caught`);
}

// 3. The paper's range is 16 to 38 weeks at the midpoint, and velocity.js refuses outside it.
for(const metric of Object.keys(PUBLISHED)){
 assert.throws(()=>velocityAt(metric,15.5),RangeError);
 assert.throws(()=>velocityAt(metric,38.5),RangeError);
 assert.doesNotThrow(()=>velocityAt(metric,16));
 assert.doesNotThrow(()=>velocityAt(metric,38));
 // An 18-to-22 week scan pair is judged at its 20-week midpoint.
 assert.equal(interval(metric,18,22).mean,velocityAt(metric,20)[0]);
}
console.log("velocity.js matches Ohuma et al. 2021 Tables 1, 4 and 5 (140 printed centiles)");
