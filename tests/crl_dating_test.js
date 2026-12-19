"use strict";
// Checks src/crl_dating.js (Papageorghiou et al., Ultrasound Obstet Gynecol
// 2014;44:641-8, doi:10.1002/uog.13448) against what the paper prints, and the
// paper's four equations against each other. Each check is also run on equations
// with one coefficient changed, to show which copying slips it would catch.
const assert=require("node:assert/strict");
const crl=require("../src/crl_dating");
const {crlEquations}=crl;
assert.throws(()=>crl.datingInterval(30,Number.MAX_VALUE), RangeError);
assert.ok(Object.values(crl.datingInterval(30)).every(Number.isFinite));
for (const z of [Infinity, -Infinity, NaN, 0, "2"]) assert.throws(()=>crl.datingInterval(45,z), RangeError);
// Finite but extreme z used to return a negative CRL and negative gestational ages.
assert.throws(()=>crl.crlAtZ(58,-10), RangeError);
assert.throws(()=>crl.datingInterval(15,40), RangeError);
assert.ok(crl.crlAtZ(58,-3)>0 && crl.datingInterval(15,3.29).envelopeLow>=0);

// Table 2 of the paper: CRL in mm, mean and SD of all scans in each completed week.
const TABLE2=[[9,27.47,4.83],[10,36.23,6.10],[11,49.39,6.62],[12,60.78,7.07],[13,72.53,7.29]];

// Equation values averaged over the seven days of a week, so they describe the same
// scans as the table. Assumes scans are spread evenly through the week.
function weekly(eq,week){
 let mean=0,sd=0;
 for(let d=0;d<7;d++){mean+=eq.meanCrl(7*week+d)/7;sd+=eq.sdCrl(7*week+d)/7}
 return {mean,sd};
}
// 1. Mean: each weekly average lies within 0.22 table SDs of the table mean. At
// these values the largest gap is 0.205 SD (week 9, 1.0 mm).
const MEAN_TOLERANCE=0.22;
function meanGap(eq){
 return Math.max(...TABLE2.map(([w,m,s])=>Math.abs(weekly(eq,w).mean-m)/s));
}
// 2. SD: the fitted SD is the spread at one exact age, while a table SD also holds
// the growth across the seven days of the week, so the fitted SD must be smaller,
// but not much: it is 81.5% to 96.6% of the table SD here. Bounds 0.8 to 1.0.
function sdRatios(eq){return TABLE2.map(([w,,s])=>weekly(eq,w).sd/s)}
function sdOk(eq){return sdRatios(eq).every(r=>r>=0.8&&r<=1.0)}
// 3. The two SD equations should agree: an SD in mm divided by the growth rate in
// mm per day is an SD in days. Over the shared range they differ by at most 8.7%
// (at 59 days); the bound is 10%.
const SD_AGREEMENT=0.10;
function sdDisagreement(eq,slope){
 let worst=0;
 for(let d=59;d<=105;d++){
   const c=eq.meanCrl(d);
   if(c<15||c>95)continue;
   worst=Math.max(worst,Math.abs(eq.sdGa(c)/(eq.sdCrl(d)/slope(d))-1));
 }
 return worst;
}
// 4. Dating is a separate regression, so CRL(GA) and GA(CRL) need not invert
// exactly, but they should come close. At these values the round trip is within
// 0.69 days (at 67 days), against a dating SD of 2.7 to 4.2 days; the bound is 0.75.
const ROUND_TRIP=0.75;
function roundTrip(eq){
 let worst=0;
 for(let d=58;d<=105;d+=0.25){
   const c=eq.meanCrl(d);
   if(c<15||c>95)continue;
   worst=Math.max(worst,Math.abs(eq.meanGa(c)-d));
 }
 return worst;
}
const coefficients={
 meanCrl:[-50.6562,0.815118,0.00535302],sdCrl:[-2.21626,0.0984894],
 meanGa:[40.9041,3.21585,0.348956],sdGa:[2.39102,0.0193474]};
function build(k){
 return {
   meanCrl:ga=>k.meanCrl[0]+k.meanCrl[1]*ga+k.meanCrl[2]*ga**2,
   sdCrl:ga=>k.sdCrl[0]+k.sdCrl[1]*ga,
   meanGa:c=>k.meanGa[0]+k.meanGa[1]*c**0.5+k.meanGa[2]*c,
   sdGa:c=>k.sdGa[0]+k.sdGa[1]*c,
   slope:ga=>k.meanCrl[1]+2*k.meanCrl[2]*ga};
}
function failures(eq){
 const out=[];
 if(meanGap(eq)>MEAN_TOLERANCE)out.push("mean");
 if(!sdOk(eq))out.push("sd");
 if(sdDisagreement(eq,eq.slope)>SD_AGREEMENT)out.push("sd agreement");
 if(roundTrip(eq)>ROUND_TRIP)out.push("round trip");
 return out;
}

// The module's equations are the ones written out here.
const reference=build(coefficients);
for(const name of Object.keys(crlEquations))
 for(const x of name.endsWith("Crl")?[58,70,84,105]:[15,40,70,95])
   assert.ok(Math.abs(crlEquations[name](x)-reference[name](x))<1e-9,`${name}(${x}) differs from the paper's coefficients`);

// The paper's own values pass every check.
assert.deepEqual(failures(reference),[],"published equations fail: "+failures(reference).join(", "));
const gap=meanGap(reference),ratios=sdRatios(reference),agreement=sdDisagreement(reference,reference.slope),trip=roundTrip(reference);
assert.ok(gap>0.20&&gap<0.21,"largest Table 2 gap moved: "+gap);
assert.ok(agreement>0.08&&agreement<0.09,"SD agreement moved: "+agreement);
assert.ok(trip>0.6&&trip<0.7,"round trip moved: "+trip);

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

// Functions: ranges, z-scores, dating, formatting.
assert.throws(()=>crl.crlMoments(57.9),RangeError);
assert.throws(()=>crl.crlMoments(105.1),RangeError);
assert.throws(()=>crl.gaFromCrl(14.9),RangeError);
assert.throws(()=>crl.gaFromCrl(95.1),RangeError);
assert.throws(()=>crl.crlZ(70,0),RangeError);
assert.throws(()=>crl.datingInterval(40,0),RangeError);
assert.equal(crl.crlZ(84,crl.crlMoments(84).mean),0);
assert.ok(Math.abs(crl.crlZ(84,crl.crlAtZ(84,1.645))-1.645)<1e-12);
const dated=crl.gaFromCrl(45);
assert.ok(dated.days>78&&dated.days<79&&Math.abs(dated.sd-3.2616)<1e-4,"CRL 45 mm dates to "+dated.days);
const interval=crl.datingInterval(45);
assert.ok(Math.abs(interval.high-interval.low-2*1.96*dated.sd)<1e-9);
assert.equal(crl.formatGestation(84),"12+0");
assert.equal(crl.formatGestation(78.9),"11+1");
assert.throws(()=>crl.formatGestation(-1),RangeError);

// A dating error carries forward. CRL 45 mm leaves a dating SD of 3.26 days. At 20
// weeks, a head circumference that is average for the CRL date reads about 0.8 SD
// high if the pregnancy is really one dating SD younger, and about 0.8 SD low if it
// is one SD older: one early scan moves a later size centile from 50th to about the
// 23rd or 78th.
const scanCrl=45,elapsed=140-crl.gaFromCrl(scanCrl).days;
const {sizeMoments}=require("../src/intergrowth_size");
const hc20=sizeMoments("Head Circumference",20).mean;
const later=crl.laterSizeZ("Head Circumference",scanCrl,elapsed,hc20);
assert.ok(Math.abs(later.weeks-20)<1e-12&&Math.abs(later.z)<1e-12);
const shifted=weeks=>{const m=sizeMoments("Head Circumference",weeks);return (hc20-m.mean)/m.sd};
assert.ok(Math.abs(later.zIfYounger-shifted(20-later.datingSdDays/7))<1e-12);
assert.ok(Math.abs(later.zIfOlder-shifted(20+later.datingSdDays/7))<1e-12);
assert.ok(later.zIfYounger>0.7&&later.zIfYounger<0.85,"zIfYounger "+later.zIfYounger);
assert.ok(later.zIfOlder<-0.7&&later.zIfOlder>-0.85,"zIfOlder "+later.zIfOlder);
assert.ok(dated.sdFromCrl>0&&dated.sdDisagreement>=0);
assert.ok(interval.envelopeLow<=interval.low&&interval.envelopeHigh>=interval.high);
assert.ok(later.zIfYoungerEnvelope>=later.zIfYounger&&later.zIfOlderEnvelope<=later.zIfOlder);
for(let c=15;c<=90;c+=5){
 const g=crl.gaFromCrl(c),iv=crl.datingInterval(c);
 assert.equal(g.sizeEquationsInRange,true);
 assert.ok(g.sdDisagreement<0.10*g.sd,"SD disagreement exceeded 10% at CRL "+c);
 assert.ok(iv.envelopeLow<=iv.low&&iv.envelopeHigh>=iv.high,"Envelope collapsed at CRL "+c);
}
// Above about 94.22 mm the dating equation (valid to 95 mm) dates past day 105, the
// end of the size equations' range. gaFromCrl(95) is 105.40 days. The size-equation
// cross-check SD is then not computed (never extrapolated) and the envelope is null.
const top=crl.gaFromCrl(95);
assert.ok(Math.abs(top.days-105.3991485937539)<1e-9);
assert.equal(top.sizeEquationsInRange,false);
assert.equal(top.sdFromCrl,null);
assert.equal(top.sdDisagreement,null);
assert.ok(top.sd>0);
const topInterval=crl.datingInterval(95);
assert.equal(topInterval.envelopeLow,null);
assert.equal(topInterval.envelopeHigh,null);
assert.ok(topInterval.low<topInterval.days&&topInterval.high>topInterval.days);
assert.equal(crl.gaFromCrl(94.2).sizeEquationsInRange,true);
assert.equal(crl.gaFromCrl(94.3).sizeEquationsInRange,false);
// crlMoments itself still refuses day 105.4: the size equations are never extrapolated.
assert.throws(()=>crl.crlMoments(top.days),RangeError);
const late=crl.laterSizeZ("Head Circumference",95,100,sizeMoments("Head Circumference",(top.days+100)/7).mean);
assert.equal(late.zIfOlderEnvelope,null);
assert.equal(late.zIfYoungerEnvelope,null);
assert.equal(late.datingSdFromCrlDays,null);
assert.ok(Math.abs(late.z)<1e-12);
for(const metric of ["Head Circumference","Abdominal Circumference","Femur Length"]){
 const m20=sizeMoments(metric,20).mean,lz=crl.laterSizeZ(metric,scanCrl,elapsed,m20);
 assert.ok(lz.zIfYoungerEnvelope>=lz.zIfYounger&&lz.zIfOlderEnvelope<=lz.zIfOlder,metric);
}
assert.throws(()=>crl.crlAtZ(84,NaN),RangeError);
assert.throws(()=>crl.datingInterval(45,-1),RangeError);
assert.throws(()=>crl.laterSizeZ("Head Circumference",scanCrl,-1,150),RangeError);
assert.throws(()=>crl.laterSizeZ("Head Circumference",scanCrl,0,60),RangeError); // before 14 weeks

// In a page, the two scripts load as plain <script> tags with no require; the
// carried-forward check must find sizeZ there too.
const vm=require("node:vm"),fs=require("node:fs");
const page=vm.createContext({});
for(const f of ["intergrowth_size.js","crl_dating.js"])vm.runInContext(fs.readFileSync(require.resolve("../src/"+f),"utf8"),page);
assert.equal(vm.runInContext(`laterSizeZ("Head Circumference",${scanCrl},${elapsed},${hc20}).zIfYounger`,page),later.zIfYounger);

console.log("crl_dating_test passed: Table 2 gap",gap.toFixed(3),"SD; SD ratio",Math.min(...ratios).toFixed(3),"to",Math.max(...ratios).toFixed(3),
 "; SD equations agree within",(agreement*100).toFixed(1)+"%; round trip",trip.toFixed(2),"days;",slips,"slips caught");
