"use strict";
// Checks src/dating_offset.js: the dating shift that best fits a later scan, with
// the CRL's dating SD as the prior on that shift.
const assert=require("node:assert/strict");
const {datingOffset}=require("../src/dating_offset");
const {sizeMoments,sizeZ}=require("../src/intergrowth_size");
const {gaFromCrl}=require("../src/crl_dating");
const METRICS=["Head Circumference","Abdominal Circumference","Femur Length"];
const crl=45,{days:crlDays,sd}=gaFromCrl(crl),elapsed=140-crlDays; // later scan at 20+0 by CRL date
const averageAt=weeks=>Object.fromEntries(METRICS.map(m=>[m,sizeMoments(m,weeks).mean]));

// An independent statement of what the module minimises.
function objective(measurements,offset){
 return Object.entries(measurements).reduce((s,[m,mm])=>s+sizeZ(m,(140+offset)/7,mm)**2,0)+(offset/sd)**2;
}
// Linearised answer: with z_i(d) ~ z_i + b_i d, the best shift is
// -sum(b_i z_i) / (sum(b_i^2) + 1/sd^2).
function linearised(measurements){
 let top=0,bottom=1/sd**2;
 for(const [m,mm] of Object.entries(measurements)){
   const z=sizeZ(m,20,mm),b=(sizeZ(m,(140+0.01)/7,mm)-sizeZ(m,(140-0.01)/7,mm))/0.02;
   top-=b*z;bottom+=b*b;
 }
 return top/bottom;
}

// 1. Every measurement is average for a pregnancy 5 days younger than the CRL date.
// The fit shifts most of the way back (the prior holds it short of 5 days), and the
// shift removes most of the scan's deviation.
const younger=averageAt((140-5)/7);
const a=datingOffset(crl,elapsed,younger);
assert.ok(Math.abs(a.datedWeeks-20)<1e-12);
assert.ok(a.offsetDays<-2.5&&a.offsetDays>-5,"offset "+a.offsetDays);
assert.ok(Math.abs(a.offsetDays-linearised(younger))<0.1,`offset ${a.offsetDays} vs linearised ${linearised(younger)}`);
assert.ok(a.explainedByDating>0.8,"explained "+a.explainedByDating);
for(const m of METRICS){
 assert.ok(a.z[m].atCrlDate<-1,m);
 assert.ok(Math.abs(a.z[m].atBestDate)<Math.abs(a.z[m].atCrlDate)/2,m);
}
// 2. Only the abdomen is small (z -2); head and femur are average. A dating shift
// would make the head and femur wrong, so the fit moves little and the abdomen
// stays well below average: this pattern points to growth, not dating.
const ac=sizeMoments("Abdominal Circumference",20);
const growth={...averageAt(20),"Abdominal Circumference":ac.mean-2*ac.sd};
const b=datingOffset(crl,elapsed,growth);
assert.ok(Math.abs(b.offsetDays)<0.6*sd,"offset "+b.offsetDays);
assert.ok(b.explainedByDating<0.3,"explained "+b.explainedByDating);
assert.ok(b.z["Abdominal Circumference"].atBestDate<-1.5);
assert.ok(Math.abs(b.offsetDays-linearised(growth))<0.1);
// 3. The answer is a minimum of the objective written out above.
for(const [measurements,result] of [[younger,a],[growth,b]]){
 const h=0.01,at=objective(measurements,result.offsetDays);
 assert.ok(at<=objective(measurements,result.offsetDays-h)&&at<=objective(measurements,result.offsetDays+h));
}
// 4. A scan that is average at the CRL date needs no shift.
const none=datingOffset(crl,elapsed,averageAt(20));
assert.ok(Math.abs(none.offsetDays)<1e-6&&none.explainedByDating===0);
// 5. Larger dating uncertainty lets the shift go further: an 80 mm CRL dates with
// a wider SD than a 20 mm CRL, so the same later scan moves further from its date.
const shift=mm=>{const g=gaFromCrl(mm);return datingOffset(mm,140-g.days,younger)};
assert.ok(shift(80).datingSdDays>shift(20).datingSdDays);
assert.ok(shift(80).offsetDays<shift(20).offsetDays);
// 6. Inputs.
assert.throws(()=>datingOffset(crl,elapsed,{}),RangeError);
assert.throws(()=>datingOffset(crl,elapsed,{"Biparietal Diameter":48}),RangeError);
assert.throws(()=>datingOffset(crl,-1,younger),RangeError);
assert.throws(()=>datingOffset(crl,0,{"Femur Length":10}),RangeError); // still before 14 weeks
assert.throws(()=>datingOffset(10,elapsed,younger),RangeError); // CRL outside 15 to 95 mm
// 7. The same answer when the three scripts load as plain page scripts.
const vm=require("node:vm"),fs=require("node:fs"),page=vm.createContext({});
for(const f of ["intergrowth_size.js","crl_dating.js","dating_offset.js"])vm.runInContext(fs.readFileSync(require.resolve("../src/"+f),"utf8"),page);
page.input=younger;
assert.equal(vm.runInContext(`datingOffset(${crl},${elapsed},input).offsetDays`,page),a.offsetDays);

console.log("dating_offset_test passed: 5-day younger scan shifts",a.offsetDays.toFixed(2),"days, explains",(100*a.explainedByDating).toFixed(0)+"%;",
 "small abdomen alone shifts",b.offsetDays.toFixed(2),"days, explains",(100*b.explainedByDating).toFixed(0)+"%");
