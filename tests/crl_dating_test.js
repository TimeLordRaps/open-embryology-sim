"use strict";
// Checks src/crl_dating.js (Papageorghiou et al., Ultrasound Obstet Gynecol
// 2014;44:641-8, doi:10.1002/uog.13448): its coefficients are the paper's, and the
// paper's four equations agree with each other. The check against the paper's own
// Table 2, and which one-coefficient copying slips each check catches, are in
// tests/crl_table2_test.js, because the table's values are kept out of the repository.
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

// The paper's Table 2 weekly means (CC BY-NC-ND 4.0) are not in this repository.
// tests/crl_table2_test.js checks the equations against them when they are typed into
// data/derived/crl_table2.js (docs/obtaining_data.md); the checks below need no table.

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
const {coefficients,build}=require("./_crl_coefficients");

// The module's equations are the ones written out in tests/_crl_coefficients.js.
const reference=build(coefficients);
for(const name of Object.keys(crlEquations))
 for(const x of name.endsWith("Crl")?[58,70,84,105]:[15,40,70,95])
   assert.ok(Math.abs(crlEquations[name](x)-reference[name](x))<1e-9,`${name}(${x}) differs from the paper's coefficients`);

// The paper's own values pass both checks.
const agreement=sdDisagreement(reference,reference.slope),trip=roundTrip(reference);
assert.ok(agreement<=SD_AGREEMENT&&trip<=ROUND_TRIP,"published equations fail the agreement or round trip check");
assert.ok(agreement>0.08&&agreement<0.09,"SD agreement moved: "+agreement);
assert.ok(trip>0.6&&trip<0.7,"round trip moved: "+trip);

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

console.log("crl_dating_test passed: SD equations agree within",(agreement*100).toFixed(1)+"%; round trip",trip.toFixed(2),
 "days (Table 2 checks: tests/crl_table2_test.js)");
