"use strict";
// Dating variation or growth variation? After an early crown-rump length (CRL) scan
// dates a pregnancy, a later scan can read small or large because the date was off
// or because the fetus grew differently. A dating error moves every measurement the
// same number of days; a growth difference need not. This finds the shift in days,
// within the CRL's dating uncertainty, that best fits the later scan, and reports
// what each measurement's z-score would be at that date.
//
// Model: a dating offset d (days) with prior N(0, s^2), where s is the CRL dating SD
// (src/crl_dating.js), and each later measurement's z-score at the shifted age
// treated as an independent standard normal (src/intergrowth_size.js). The published
// standards give no correlation between measurements, and head, abdomen and femur
// sizes are positively correlated, so treating them as independent overstates how
// much evidence a scan holds for a common shift. The result describes the scan; it
// is not a diagnosis. Synthetic scenarios only.
const DATING_METRICS=["Head Circumference","Abdominal Circumference","Femur Length"];
function datingOffset(crlMillimetres,daysSinceScan,measurements){
 const dating=typeof require==="function"?require("./crl_dating"):globalThis;
 const size=typeof require==="function"?require("./intergrowth_size"):globalThis;
 if(!Number.isFinite(daysSinceScan)||daysSinceScan<0)throw RangeError("Days since the scan must be zero or more");
 const metrics=Object.keys(measurements||{});
 if(!metrics.length)throw RangeError("Give at least one later measurement");
 for(const m of metrics)if(!DATING_METRICS.includes(m))throw RangeError("Use "+DATING_METRICS.join(", ")+"; "+m+" is not one of them");
 const {days,sd}=dating.gaFromCrl(crlMillimetres),start=days+daysSinceScan;
 const zAt=offset=>metrics.map(m=>size.sizeZ(m,(start+offset)/7,measurements[m]));
 const objective=offset=>zAt(offset).reduce((s,z)=>s+z*z,0)+(offset/sd)**2;
 // The shifted age must stay inside the size standard (14 to 40 weeks).
 const low=Math.max(-4*sd,14*7-start),high=Math.min(4*sd,40*7-start);
 if(!(low<=0&&high>=0))throw RangeError("The later scan must fall between 14 and 40 weeks");
 let best=0,bestValue=objective(0);
 for(let x=low;x<=high;x+=sd/200){const v=objective(x);if(v<bestValue){best=x;bestValue=v}}
 // Golden-section refinement around the grid minimum.
 let a=Math.max(low,best-sd/200),b=Math.min(high,best+sd/200);
 const g=(Math.sqrt(5)-1)/2;
 for(let i=0;i<60;i++){const c=b-g*(b-a),d=a+g*(b-a);if(objective(c)<objective(d))b=d;else a=c}
 best=(a+b)/2;
 const atDate=zAt(0),atBest=zAt(best),sum=zs=>zs.reduce((s,z)=>s+z*z,0);
 return {
   datedWeeks:start/7,datingSdDays:sd,offsetDays:best,offsetInSds:best/sd,
   z:Object.fromEntries(metrics.map((m,i)=>[m,{atCrlDate:atDate[i],atBestDate:atBest[i]}])),
   // Share of the scan's squared deviation from the standard that the shift removes.
   explainedByDating:sum(atDate)>0?1-sum(atBest)/sum(atDate):0};
}
if(typeof module!=="undefined")module.exports={datingOffset,DATING_METRICS};
