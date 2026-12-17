"use strict";
// Offline cross-check of the bundled INTERGROWTH-21st centile tables against the
// published fitted equations (Papageorghiou et al., Lancet 2014, Table 2).
// The tables in src/reference_data.js were extracted from Oxford PDFs by
// src/verify_reference.py; the equations are an independent route to the same values.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {sizeEquations,sizeMoments,sizeCentile,sizeZ,compareTable,ellipsePerimeter,centileZ}=require("../src/intergrowth_size");
const growthReference=new Function(fs.readFileSync(require.resolve("../src/reference_data.js"),"utf8")+";return growthReference")();

// 1. Every published value lies within 0.1 mm of the equations. Tables print one
// decimal (0.05 mm rounding) and the paper rounds coefficients, so a little more
// than 0.05 mm is expected; anything near 0.1 mm would point to a transcription slip.
const TOLERANCE=0.1;
let checked=0;
for(const metric of ["Head Circumference","Abdominal Circumference","Femur Length"]){
 const rows=growthReference[metric].rows;
 assert.deepEqual(rows.map(r=>r[0]),Array.from({length:27},(_,i)=>14+i),metric+" weeks");
 const worst=compareTable(metric,rows);
 assert.ok(worst.difference<TOLERANCE,`${metric} week ${worst.week} centile ${worst.centile}: table ${worst.table} vs equation ${worst.equation}`);
 checked+=3*rows.length;
 console.log(metric.padEnd(24),"largest |table - equation|",worst.difference.toFixed(4),"mm at week",worst.week,"centile",worst.centile);
}
assert.equal(checked,243);

// 2. Falsification: the check must catch a 0.2 mm slip in any single cell.
for(const metric of ["Head Circumference","Abdominal Circumference","Femur Length"]){
 for(const [r,c] of [[0,1],[13,2],[26,3]]){
   const rows=structuredClone(growthReference[metric].rows);
   rows[r][c]=Math.round((rows[r][c]+0.2)*10)/10;
   assert.ok(compareTable(metric,rows).difference>=TOLERANCE,metric+" perturbation not detected");
 }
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
console.log("intergrowth_size_test passed:",checked,"table values,",Object.keys(sizeEquations).length,"measurements");
