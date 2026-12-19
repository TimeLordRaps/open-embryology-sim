"use strict";
// Offline checks of src/reading_noise.js, the single-reading SDs implied by Sarris et al.
// (2012, doi:10.1002/uog.10082). Its abstract gives 95% limits of agreement for the
// difference between two readings:
//   percent, same observer:       HC 3.0  AC 5.3  FL 6.6
//   percent, different observers: HC 4.9  AC 8.8  FL 11.1
//   Z-score, same observer:       HC 0.67 AC 0.90 FL 0.94
//   Z-score, different observers: HC 0.99 AC 1.35 FL 1.43
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const noise=require("../src/reading_noise.js");
const {repeatExperiment}=require("../src/repeat.js");
const {renderReport,demo}=require("../src/reading_noise_report.js");
const {METRICS,sarrisLimits,readingSD,readingNoisePreset,compareNoise}=noise;

const PUBLISHED={
 "Head Circumference":[3.0,4.9,0.67,0.99],
 "Abdominal Circumference":[5.3,8.8,0.90,1.35],
 "Femur Length":[6.6,11.1,0.94,1.43]
};
// 1. The constants are the published ones, and the percentages match the repeat-scan
// panel in src/repeat.js, so the two modules cannot drift apart.
for(const [m,[ps,pd,zs,zd]] of Object.entries(PUBLISHED)){
 assert.deepEqual(sarrisLimits[m],{percent:{same:ps,different:pd},zscore:{same:zs,different:zd}},m);
 for(const [observer,value] of [["same",ps],["different",pd]])
   assert.equal(repeatExperiment(m,[{week:20,observed:100}],observer,{}).limit,value,`${m} ${observer}`);
}
assert.deepEqual(METRICS,Object.keys(PUBLISHED));

// 2. The conversion. Draw pairs of readings with independent errors of SD s and check that
// 95% of their differences fall inside +-PAIR_FACTOR*s. Seeded, so the check is fixed.
let state=0x2545f491;
const uniform=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return ((state>>>0)+.5)/4294967296};
const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
assert.ok(Math.abs(noise.PAIR_FACTOR-1.96*Math.SQRT2)<1e-15);
{
 const s=readingSD("Femur Length",30,"same"),limit=s*noise.PAIR_FACTOR,draws=200000;
 let inside=0;
 for(let i=0;i<draws;i++)inside+=Math.abs(s*normal()-s*normal())<=limit;
 const share=inside/draws;
 assert.ok(Math.abs(share-.95)<.003,`share inside the limits ${share}`);
}

// 3. Percent route: SD equals limit% x INTERGROWTH median / 2.772, by hand at one week.
// Medians at 20 weeks from reference_data.js: HC 172.5, AC 147.7, FL 31.3.
const near=(a,b,tol=1e-9)=>Math.abs(a-b)<=tol;
for(const [m,size] of [["Head Circumference",172.5],["Abdominal Circumference",147.7],["Femur Length",31.3]]){
 assert.ok(near(readingSD(m,20,"same"),PUBLISHED[m][0]/100*size/(1.96*Math.SQRT2)),m);
 assert.ok(near(readingSD(m,20,"different"),PUBLISHED[m][1]/100*size/(1.96*Math.SQRT2)),m);
}

// 4. Shape the paper reports: in millimetres the SD grows with gestation for every
// measurement, route and observer; as a share of the median size it stays constant
// (percent route).
for(const m of METRICS)for(const o of ["same","different"])for(const r of ["percent","zscore"]){
 let previous=0;
 for(let w=14;w<=40;w++){
   const sd=readingSD(m,w,o,r);
   assert.ok(sd>previous,`${m} ${o} ${r} week ${w}`);
   previous=sd;
 }
}
const reference=new Function(fs.readFileSync(path.join(__dirname,"../src/reference_data.js"),"utf8")+";return growthReference")();
for(const m of METRICS)for(const o of ["same","different"]){
 const share=w=>readingSD(m,w,o,"percent")/reference[m].rows.find(r=>r[0]===w)[2];
 for(let w=15;w<=40;w++)assert.ok(Math.abs(share(w)-share(14))<1e-12,`${m} ${o} share week ${w}`);
}
// Different observers disagree more than one observer with themself, as published.
for(const m of METRICS)for(let w=14;w<=40;w++)
 for(const r of ["percent","zscore"])assert.ok(readingSD(m,w,"different",r)>readingSD(m,w,"same",r));

// 5. The two routes convert the same limits through different size references, so they
// are not independent; they should still land in the same range. They are within a factor of two everywhere from 14 to 40 weeks; the
// largest gap is femur length late in pregnancy, where the percent route is higher.
let worst={ratio:1};
for(const m of METRICS)for(const o of ["same","different"])for(let w=14;w<=40;w++){
 const a=readingSD(m,w,o,"percent"),b=readingSD(m,w,o,"zscore");
 const ratio=Math.max(a/b,b/a);
 if(ratio>worst.ratio)worst={ratio,m,o,w,a,b};
}
assert.ok(worst.ratio<2,`routes differ by ${worst.ratio}`);
assert.equal(worst.m,"Femur Length");
assert.ok(worst.a>worst.b);

// 6. Inputs outside the study or the reference are refused, not extrapolated.
for(const bad of [[ "Biparietal Diameter",20],["Femur Length",13],["Femur Length",41],["Femur Length",20.5]])
 assert.throws(()=>readingSD(...bad),RangeError);
assert.throws(()=>readingSD("Femur Length",20,"both"),RangeError);
assert.throws(()=>readingSD("Femur Length",20,"same","centile"),RangeError);
assert.throws(()=>compareNoise(0),RangeError);

// 7. The preset plugs straight into the growth model where it fits its 0.5-10 mm range,
// and says so honestly where it does not.
{
 const {individualGrowth}=require("../src/individual_growth.js");
 const base={anchor:{week:18,sizes:[149,125,26]},step:6,noise:3,spread:3,persistence:.5,
   headAbdomen:.8,headFemur:.6,residual:.5,seed:1};
 for(let w=14;w<=40;w++)for(const o of ["same","different"]){
   const p=readingNoisePreset(w,o);
   assert.equal(p.values.length,3);
   assert.deepEqual(p.values,METRICS.map(m=>readingSD(m,w,o)));
   const run=()=>individualGrowth({...base,readingNoise:p.values},[24],[],false);
   if(p.withinModel)run();else assert.throws(run,RangeError,`week ${w} ${o}`);
 }
 assert.equal(readingNoisePreset(16,"same").withinModel,false);
 assert.equal(readingNoisePreset(17,"same").withinModel,true);
 assert.equal(readingNoisePreset(36,"different").withinModel,true);
 assert.equal(readingNoisePreset(37,"different").withinModel,false);
}

// 8. The findings stated in docs/reading_noise.md, checked against the module.
const three=compareNoise(3),six=compareNoise(6);
const at=(rows,m,w)=>rows.find(r=>r.metric===m&&r.week===w);
assert.ok(three.filter(r=>r.metric==="Femur Length").every(r=>r.position==="above"));
assert.ok(at(three,"Femur Length",18).ratioToHigh>2.5);
assert.equal(at(three,"Abdominal Circumference",20).position,"within");
assert.equal(at(three,"Abdominal Circumference",24).position,"below");
assert.ok(six.filter(r=>r.week===18).every(r=>r.position==="above"));
for(const r of [...three,...six]){
 assert.ok(r.low<r.high);
 assert.equal(r.position,r.sd<r.low?"below":r.sd>r.high?"above":"within");
}
// Same-observer noise from the study narrows the 36-week femur forecast and widens the
// abdominal one, compared with the flat 3 mm default.
{
 const [flat,,same]=demo();
 assert.deepEqual(flat.noise,[3,3,3]);
 assert.ok(same.widths[2]<flat.widths[2]*.85,"femur forecast narrower");
 assert.ok(same.widths[1]>flat.widths[1],"abdominal forecast wider");
 for(const r of demo())for(const w of r.widths)assert.ok(Number.isFinite(w)&&w>0);
}

// 9. The committed page is exactly what the module produces now.
const committed=fs.readFileSync(path.join(__dirname,"..","docs","reading_noise.md"),"utf8");
assert.equal(committed,renderReport(),"docs/reading_noise.md is stale: run node src/reading_noise_report.js");

console.log(`reading_noise_test passed: routes within ${worst.ratio.toFixed(2)}x (widest: ${worst.m}, ${worst.o}, week ${worst.w})`);
