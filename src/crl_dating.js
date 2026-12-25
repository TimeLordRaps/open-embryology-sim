"use strict";
// First-trimester dating from crown-rump length (CRL), 58 to 105 days (8+2 to 15+0
// weeks) and CRL 15 to 95 mm. Papageorghiou AT et al. International standards for
// early fetal size and pregnancy dating based on ultrasound measurement of
// crown-rump length in the first trimester of pregnancy. Ultrasound Obstet Gynecol
// 2014;44:641-8. doi:10.1002/uog.13448 (open access, PMC4286014). The four
// regression equations are copied digit for digit from the paper's text. Gestational
// age (GA) is in days since the last menstrual period, CRL in millimetres.
//
// What is checked, in tests/crl_dating_test.js:
//  - the mean equation against the paper's Table 2 weekly means (all within 0.21 SD);
//  - the two SD equations against each other (SD of GA should be about SD of CRL
//    divided by the growth rate; they agree within 9%);
//  - the dating equation against the size equation (round trip within 0.7 days).
// Not checked: the fitted centile chart (Table 3 is printed as an image) and the
// INTERGROWTH-21st online centile tables, which could not be read from here.
//
// These describe healthy, well-nourished pregnancies dated by a certain last period.
// They are a reference for synthetic scenarios here, not a clinical tool.
const crlEquations={
 meanCrl:ga=>-50.6562+0.815118*ga+0.00535302*ga**2,
 sdCrl:ga=>-2.21626+0.0984894*ga,
 meanGa:crl=>40.9041+3.21585*crl**0.5+0.348956*crl,
 sdGa:crl=>2.39102+0.0193474*crl};
const crlRange={days:[58,105],millimetres:[15,95]};
function checkDays(days){
 if(!Number.isFinite(days)||days<crlRange.days[0]||days>crlRange.days[1])
   throw RangeError("Gestational age must be "+crlRange.days.join(" to ")+" days");
}
function checkCrl(millimetres){
 if(!Number.isFinite(millimetres)||millimetres<crlRange.millimetres[0]||millimetres>crlRange.millimetres[1])
   throw RangeError("Crown-rump length must be "+crlRange.millimetres.join(" to ")+" mm");
}
// Mean and SD of CRL in millimetres at an exact gestational age in days.
function crlMoments(days){
 checkDays(days);
 return {mean:crlEquations.meanCrl(days),sd:crlEquations.sdCrl(days)};
}
// CRL in millimetres at a z-score (for example -1.645, 0 or 1.645).
function crlAtZ(days,z){
 if(!Number.isFinite(z))throw RangeError("z must be a finite number");
 const {mean,sd}=crlMoments(days);
 const millimetres=mean+z*sd;
 if(!(millimetres>0))throw RangeError("z gives a crown-rump length of zero or less");
 return millimetres;
}
// A CRL measurement -> z-score against the standard at that age.
function crlZ(days,millimetres){
 if(!Number.isFinite(millimetres)||millimetres<=0)throw RangeError("Measurement must be positive millimetres");
 const {mean,sd}=crlMoments(days);
 return (millimetres-mean)/sd;
}
// Gestational age in days, with its SD in days, estimated from a CRL measurement.
// Also reports sdFromCrl (sdCrl / d(meanCrl)/d(ga)) and sdDisagreement so the
// ~9% discrepancy between the two published SD equations is not discarded.
//
// The dating equations cover CRL 15 to 95 mm, but above about 94.22 mm they date the
// pregnancy past day 105, the end of the size equations' range (gaFromCrl(95) is
// 105.40 days). sdFromCrl needs the size equations at that age, so there it is not
// computed (never extrapolated): sdFromCrl and sdDisagreement are null and
// sizeEquationsInRange is false. The dated age itself comes from the dating
// equation inside its own CRL range and is still returned.
function gaFromCrl(millimetres){
 checkCrl(millimetres);
 const days=crlEquations.meanGa(millimetres);
 const sd=crlEquations.sdGa(millimetres);
 const sizeEquationsInRange=days>=crlRange.days[0]&&days<=crlRange.days[1];
 if(!sizeEquationsInRange)return {days,sd,sdFromCrl:null,sdDisagreement:null,sizeEquationsInRange};
 const slope=0.815118+2*0.00535302*days;
 const sdFromCrl=crlEquations.sdCrl(days)/slope;
 return {days,sd,sdFromCrl,sdDisagreement:Math.abs(sd-sdFromCrl),sizeEquationsInRange};
}
// Range of gestational age that a CRL leaves open, at +/- z SD (default 1.96, 95%).
// envelopeLow/envelopeHigh widen the interval to the larger of sdGa and sdFromCrl.
// Where sdFromCrl cannot be computed (CRL above about 94.22 mm, see gaFromCrl) the
// envelope is null, never a narrower stand-in.
function datingInterval(millimetres,z=1.96){
 if(!Number.isFinite(z)||!(z>0))throw RangeError("z must be finite and positive");
 const {days,sd,sdFromCrl,sdDisagreement}=gaFromCrl(millimetres);
 const sdMax=sdFromCrl===null?null:Math.max(sd,sdFromCrl);
 const interval={
   days,
   low:days-z*sd,
   high:days+z*sd,
   envelopeLow:sdMax===null?null:days-z*sdMax,
   envelopeHigh:sdMax===null?null:days+z*sdMax,
   sdDisagreement
 };
 if(!Object.values(interval).every(v=>v===null||Number.isFinite(v)))
   throw RangeError("z produces non-finite dating interval bounds");
 if(interval.low<0||(interval.envelopeLow!==null&&interval.envelopeLow<0))
   throw RangeError("z produces a negative gestational age");
 return interval;
}
// Days -> "weeks+days", rounding down to whole days as dating reports do.
function formatGestation(days){
 if(!Number.isFinite(days)||days<0)throw RangeError("Days must be a non-negative number");
 const whole=Math.floor(days+1e-9);
 return Math.floor(whole/7)+"+"+(whole%7);
}
// A dating error in days stays the same size for the rest of the pregnancy. Given the
// CRL used for dating, the days since that scan and a later size measurement, return
// the measurement's INTERGROWTH-21st size z-score at the CRL date and at the dates
// one SD earlier and later. The later age must fall in the size standard's 14 to 40
// week range at all three dates.
function laterSizeZ(metric,crlMillimetres,daysSinceScan,millimetres){
 if(!Number.isFinite(daysSinceScan)||daysSinceScan<0)throw RangeError("Days since the scan must be zero or more");
 const size=typeof require==="function"?require("./intergrowth_size"):globalThis;
 const {days,sd,sdFromCrl}=gaFromCrl(crlMillimetres),at=offset=>(days+daysSinceScan+offset)/7;
 const sdMax=sdFromCrl===null?null:Math.max(sd,sdFromCrl);
 return {
   weeks:at(0),
   z:size.sizeZ(metric,at(0),millimetres),
   zIfOlder:size.sizeZ(metric,at(sd),millimetres),
   zIfYounger:size.sizeZ(metric,at(-sd),millimetres),
   zIfOlderEnvelope:sdMax===null?null:size.sizeZ(metric,at(sdMax),millimetres),
   zIfYoungerEnvelope:sdMax===null?null:size.sizeZ(metric,at(-sdMax),millimetres),
   datingSdDays:sd,
   datingSdFromCrlDays:sdFromCrl};
}
if(typeof module!=="undefined")
 module.exports={crlEquations,crlRange,crlMoments,crlAtZ,crlZ,gaFromCrl,datingInterval,formatGestation,laterSizeZ};
