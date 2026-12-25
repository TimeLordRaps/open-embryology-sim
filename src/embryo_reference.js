"use strict";
// Reference values for one crown-rump length (CRL), for pages/reference.html.
// No new science here: it gathers what the repository already implements.
//  - Dating: src/crl_dating.js (INTERGROWTH-21st, Papageorghiou et al. 2014),
//    15 to 95 mm only; the 95% range is the published SD of gestational age at
//    that length, times 1.96. Class B (weak): the two published SD equations
//    disagree by up to about 9%, so the wider envelope is shown too.
//  - Embryonic volume: the Rousian et al. (2010) equations, as in
//    src/embryo_volume_prior.py (same coefficients and ranges; the age equation
//    uses the 2012 corrigendum). Class T: regression means only, no residual SD
//    or n is published with them here, so no interval is given.
//  - Carnegie stages 13 to 18: src/early_crl_bands.js, precomputed from
//    src/early_crl_bounds.py (Santos et al.); class B with very small n.
// Nothing is extrapolated: a value outside a source's range is refused in words.
// Reference values for synthetic scenarios and teaching. Not for clinical use.
const embryoVolume={
 crlRange:[2,70],     // mm; src/embryo_volume_prior.py CRL_MM_RANGE
 daysRange:[40,90],   // days since the last period; GA_DAYS_RANGE, 5+5 to 12+6 weeks
 fromCrl(mm){
  if(!(Number.isFinite(mm)&&mm>=this.crlRange[0]&&mm<=this.crlRange[1]))
   throw RangeError("CRL outside "+this.crlRange.join(" to ")+" mm");
  return 10**(-3.56+2.72*Math.log10(mm));
 },
 fromDays(days){
  if(!(Number.isFinite(days)&&days>=this.daysRange[0]&&days<=this.daysRange[1]))
   throw RangeError("Age outside "+this.daysRange.join(" to ")+" days");
  return 10**(-16.10+9.03*Math.log10(days));
 }
};

// Text typed in the box -> millimetres, or an explanation in words.
const MAX_TYPED_MM=1000; // no crown-rump length comes near this; anything above is a typing or units slip
const MIN_TYPED_MM=0.001; // a micrometre: below anything measurable as a crown-rump length
function parseLength(text){
 const raw=String(text==null?"":text).trim();
 if(!raw)return {ok:false,reason:"Type a crown-rump length in millimetres, for example 30 or 30.5."};
 if(/^-\s*[0-9]/.test(raw))return {ok:false,reason:"The length must be more than 0 mm."};
 if(/^[0-9]{1,3}(,[0-9]{3})+$/.test(raw))return {ok:false,reason:"Type the number without a comma: "+raw.replace(/,/g,"")+
  " if the comma separates thousands, or "+raw.replace(",",".")+" if it is a decimal comma."};
 if(/^[0-9]+,[0-9]+$/.test(raw))return {ok:false,reason:"Use a point for decimals: type "+raw.replace(",",".")+", not "+raw+"."};
 if(!/^[0-9]+(\.[0-9]+)?$/.test(raw))return {ok:false,reason:"The length must be a plain number of millimetres, for example 30 or 30.5."};
 const mm=Number(raw);
 if(!(mm>0))return {ok:false,reason:"The length must be more than 0 mm."};
 if(mm<MIN_TYPED_MM)return {ok:false,reason:"That is less than "+MIN_TYPED_MM+" mm, below anything measurable as a crown-rump length; check the number and the units (millimetres)."};
 if(!(mm<=MAX_TYPED_MM))return {ok:false,reason:"That is more than "+MAX_TYPED_MM+" mm, far beyond any embryo; check the number and the units (millimetres)."};
 return {ok:true,mm,text:raw};
}

function fmt(value,digits){return Number(value).toFixed(digits)}
function rangeWords(range,unit){return range[0]+" to "+range[1]+" "+unit}

function referenceValues(mm,dating,bands){
 // In a page, pass both: top-level const in a classic script is not a property of globalThis.
 if(!dating)dating=require("./crl_dating");
 if(bands===undefined)bands=require("./early_crl_bands").earlyCrlBands;
 if(!(Number.isFinite(mm)&&mm>0))throw RangeError("Length must be a positive number of millimetres");
 const out={mm};
 const datingRange=dating.crlRange.millimetres;
 if(mm<datingRange[0]||mm>datingRange[1]){
  out.dating={ok:false,reason:"No date is given: "+mm+" mm is outside "+rangeWords(datingRange,"mm")+
   ", the lengths the INTERGROWTH-21st dating equation was fitted on. The program does not extrapolate beyond them."};
 }else{
  const i=dating.datingInterval(mm);
  // Ages are shown to 0.01 day, so weeks+days come from the same rounded value: 104.9965 days is
  // shown as 105.00 days and 15+0, never as 105.00 days and 14+6.
  const shown=x=>Math.round(x*100)/100;
  out.dating={ok:true,days:i.days,low:i.low,high:i.high,envelopeLow:i.envelopeLow,envelopeHigh:i.envelopeHigh,
   weeks:dating.formatGestation(shown(i.days)),lowWeeks:dating.formatGestation(shown(i.low)),highWeeks:dating.formatGestation(shown(i.high)),
   sdDisagreement:i.sdDisagreement};
 }
 if(mm<embryoVolume.crlRange[0]||mm>embryoVolume.crlRange[1]){
  out.volumeFromLength={ok:false,reason:"No volume from length: "+mm+" mm is outside "+rangeWords(embryoVolume.crlRange,"mm")+
   ", the range this program allows for the Rousian length equation."};
 }else out.volumeFromLength={ok:true,cm3:embryoVolume.fromCrl(mm)};
 if(!out.dating.ok){
  out.volumeFromAge={ok:false,reason:"No volume from age: it needs the INTERGROWTH-21st date, which is not given for this length."};
 }else if(out.dating.days<embryoVolume.daysRange[0]||out.dating.days>embryoVolume.daysRange[1]){
  out.volumeFromAge={ok:false,reason:"No volume from age: the dated age, "+fmt(out.dating.days,1)+" days, is outside "+
   rangeWords(embryoVolume.daysRange,"days")+" (5+5 to 12+6 weeks), the ages the Rousian age equation covers."};
 }else out.volumeFromAge={ok:true,cm3:embryoVolume.fromDays(out.dating.days),days:out.dating.days};
 if(!bands){
  out.stages={ok:false,reason:"The stage 13 to 18 table has not been generated in this copy (see tools/reference_values.py)."};
 }else{
  // Units check, the same rule as src/early_crl_bounds.py stages_consistent_with.
  const inside=x=>bands.stages.some(b=>b.prediction[0]<=x&&x<=b.prediction[1]);
  const lowCut=Math.min(...bands.stages.map(b=>b.mean))/3,high=Math.max(...bands.stages.map(b=>b.prediction[1]));
  const found=inside(mm);
  if(mm<lowCut&&inside(mm*10)){
   out.stages={ok:false,reason:"No stage table is given: "+mm+" mm is below a third of every stage's mean length, and "+
    Number((mm*10).toPrecision(12))+" mm would fit. Check the units: crown-rump length in millimetres, not centimetres."};
   return out;
  }
  if(!found&&mm>3*high&&inside(mm/10)){
   out.stages={ok:false,reason:"No stage table is given: no stage allows "+mm+" mm, but "+Number((mm/10).toPrecision(12))+
    " mm would fit. Check the units: crown-rump length in millimetres."};
   return out;
  }
  out.stages={ok:true,level:bands.level,rows:bands.stages.map(s=>({stage:s.stage,n:s.n,embryos:s.embryos,mean:s.mean,sd:s.sd,
   meanCi:s.mean_ci,sdCi:s.sd_ci,prediction:s.prediction,
   containsLength:s.prediction[0]<=mm&&mm<=s.prediction[1]})),uncovered:bands.uncovered_stages};
 }
 return out;
}

if(typeof module!=="undefined")module.exports={embryoVolume,parseLength,referenceValues};
