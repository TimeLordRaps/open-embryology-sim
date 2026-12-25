"use strict";
// INTERGROWTH-21st fitted equations (Papageorghiou et al., Lancet 2014, Table 2).
// The repository bundles no published centile table (Oxford reuse terms UNKNOWN):
// src/reference_data.js computes its rows from these equations, and the official
// tables are compared with the equations only when a user has fetched them into the
// gitignored data/ folder (python -B fetch_sources.py; tests/intergrowth_tables_test.py).
const assert=require("node:assert/strict");
const {sizeEquations,sizeMoments,sizeCentile,sizeZ,sizeZLimit,compareTable,ellipsePerimeter,centileZ}=require("../src/intergrowth_size");
const {growthReference}=require("../src/reference_data");

// 1. The reference rows are the equations, unrounded, over 14 to 40 exact weeks only.
const TOLERANCE=0.1;
let checked=0;
for(const metric of ["Head Circumference","Abdominal Circumference","Femur Length"]){
 const entry=growthReference[metric];
 assert.equal(entry.computed,true);
 assert.equal(entry.source,"https://doi.org/10.1016/S0140-6736(14)61490-2");
 assert.ok(!("sha256" in entry),"no digest of a copied table");
 const rows=entry.rows;
 assert.deepEqual(rows.map(r=>r[0]),Array.from({length:27},(_,i)=>14+i),metric+" weeks");
 for(const [week,...values] of rows)[10,50,90].forEach((c,i)=>assert.equal(values[i],sizeCentile(metric,week,c)));
 assert.equal(compareTable(metric,rows).difference,0);
 assert.ok(Object.isFrozen(entry)&&Object.isFrozen(rows)&&Object.isFrozen(rows[0]));
 checked+=3*rows.length;
}
assert.equal(checked,243);
// No week outside the stated range is ever produced.
assert.ok(Object.values(growthReference).every(e=>e.rows.every(r=>r[0]>=14&&r[0]<=40)));

// 2. compareTable on a one-decimal table (the published format, here built from the
// equations so that no Oxford value is copied): rounding stays under 0.05 mm, and a
// 0.2 mm slip in any single cell is caught.
for(const metric of ["Head Circumference","Abdominal Circumference","Femur Length"]){
 const printed=growthReference[metric].rows.map(r=>r.map((v,i)=>i?Math.round(v*10)/10:v));
 assert.ok(compareTable(metric,printed).difference<=0.05+1e-9);
 for(const [r,c] of [[0,1],[13,2],[26,3]]){
   const rows=structuredClone(printed);
   rows[r][c]=Math.round((rows[r][c]+0.2)*10)/10;
   assert.ok(compareTable(metric,rows).difference>=TOLERANCE,metric+" perturbation not detected");
 }
 // An empty table, a missing cell or a non-numeric cell used to report a difference
 // of 0 (NaN fails every comparison), which read as perfect agreement.
 assert.throws(()=>compareTable(metric,[]),RangeError);
 assert.throws(()=>compareTable(metric,undefined),RangeError);
 for(const bad of [NaN,null,undefined,"105.0",Infinity]){
   const rows=structuredClone(printed);
   rows[5][2]=bad;
   assert.throws(()=>compareTable(metric,rows),RangeError,metric+" "+String(bad));
 }
 assert.throws(()=>compareTable(metric,[[NaN,1,2,3]]),RangeError);
 assert.throws(()=>compareTable(metric,[[13,1,2,3]]),RangeError); // outside 14-40, never extrapolated
}

// 3. Shape: means rise and SDs stay positive across 14 to 40 weeks for all five
// measurements (femur and abdominal SD formulas are polynomials, so check, not assume).
for(const metric of Object.keys(sizeEquations)){
 let previous=-Infinity;
 for(let week=14;week<=40;week+=0.25){
   const {mean,sd}=sizeMoments(metric,week);
   assert.ok(mean>previous,metric+" mean not increasing at "+week);
   // Coefficient of variation: about 12% at most (femur length at 14 weeks).
   assert.ok(sd>0&&sd<0.15*mean,metric+" SD implausible at "+week);
   previous=mean;
 }
}

// 4. Internal geometric consistency of three separately fitted equations: the head
// circumference should be close to the perimeter of an ellipse with the occipitofrontal
// and biparietal diameters as axes. BPD is measured outer-to-inner and OFD outer-to-outer,
// so exact agreement is not expected.
let worstEllipse=0;
for(let week=14;week<=40;week++){
 const hc=sizeMoments("Head Circumference",week).mean;
 const ellipse=ellipsePerimeter(sizeMoments("Occipitofrontal Diameter",week).mean,sizeMoments("Biparietal Diameter",week).mean);
 worstEllipse=Math.max(worstEllipse,Math.abs(ellipse/hc-1));
 if(week>=16)assert.ok(Math.abs(ellipse/hc-1)<0.01,"ellipse vs HC at "+week);
}
assert.ok(worstEllipse<0.02);
console.log("Ellipse perimeter from OFD and BPD vs HC, largest relative gap 14-40 weeks:",(100*worstEllipse).toFixed(2)+"%");
// Ramanujan's approximation is exact for a circle.
assert.ok(Math.abs(ellipsePerimeter(10,10)-10*Math.PI)<1e-12);
// Zero, negative or non-numeric diameters used to return NaN or a negative perimeter.
for (const [major,minor] of [[0,0],[-10,-5],[10,-5],[NaN,5],[Infinity,5],["10",5]])
 assert.throws(()=>ellipsePerimeter(major,minor),RangeError,String([major,minor]));

// 5. z-scores invert centiles; inputs outside the standard are refused.
for(const [c,z] of Object.entries(centileZ)){
 const value=sizeCentile("Femur Length",30,Number(c));
 assert.ok(Math.abs(sizeZ("Femur Length",30,value)-z)<1e-12);
}
assert.throws(()=>sizeMoments("Head Circumference",13.9),RangeError);
assert.throws(()=>sizeMoments("Head Circumference",40.1),RangeError);
assert.throws(()=>sizeMoments("Crown Rump Length",20),RangeError);
assert.throws(()=>sizeCentile("Femur Length",20,25),RangeError);
assert.throws(()=>sizeZ("Femur Length",20,-1),RangeError);
// Inherited property names are not centiles (they used to give NaN).
for(const c of ["toString","__proto__","valueOf","constructor","hasOwnProperty",{},[],null,undefined,true,NaN])
 assert.throws(()=>sizeCentile("Femur Length",20,c),RangeError,String(c));
assert.equal(sizeCentile("Femur Length",20,"50"),sizeMoments("Femur Length",20).mean);
// Booleans and strings are not millimetres.
for(const mm of [true,false,"30",null,undefined,NaN,Infinity])assert.throws(()=>sizeZ("Femur Length",20,mm),RangeError,String(mm));
// Units: a value more than six SDs from the standard is refused with a units hint.
// A 20-week head circumference of 175 mm entered as 17.5 (centimetres) is about -20 SD.
assert.equal(sizeZLimit,6);
const hc20=sizeMoments("Head Circumference",20);
assert.throws(()=>sizeZ("Head Circumference",20,hc20.mean/10),/check the units \(millimetres, not centimetres\)/);
assert.throws(()=>sizeZ("Femur Length",30,10*sizeMoments("Femur Length",30).mean),/beyond ±6/);
assert.ok(Math.abs(sizeZ("Head Circumference",20,hc20.mean+5.99*hc20.sd)-5.99)<1e-9);
assert.throws(()=>sizeZ("Head Circumference",20,hc20.mean+6.01*hc20.sd),RangeError);
console.log("intergrowth_size_test passed:",checked,"equation reference values,",Object.keys(sizeEquations).length,"measurements");
