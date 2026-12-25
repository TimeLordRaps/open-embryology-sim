"use strict";
// Draws pages/reference.html from src/embryo_reference.js. Every value put into
// the page goes through esc(), numbers included, so nothing typed or computed can
// become markup. render() returns a string so tests can check it without a browser.
function esc(value){
 return String(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")
  .replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
function num(value,digits){return esc(Number(value).toFixed(digits))}
function sig(value){return esc(Number(value).toPrecision(3))}
function refused(reason){return '<p class="refused" role="status">'+esc(reason)+"</p>"}

function renderReference(typed,result){
 if(!result.ok)return '<p class="refused" role="alert">'+esc(result.reason)+"</p>";
 const r=result.values,d=r.dating,parts=[];
 parts.push('<h2>Crown-rump length '+esc(r.mm)+' mm</h2>');
 parts.push('<section id="dating"><h3>Gestational age (INTERGROWTH-21st)</h3>');
 if(d.ok){
  // Above about 94.22 mm the second SD is null (src/crl_dating.js); never print it as 0.
  const envelope=d.envelopeLow!==null&&d.envelopeHigh!==null&&d.sdDisagreement!==null;
  parts.push('<table class="values"><tbody>'+
   '<tr><th scope="row">Estimated age</th><td><b>'+esc(d.weeks)+'</b> weeks+days ('+num(d.days,2)+' days since the last menstrual period)</td></tr>'+
   '<tr><th scope="row">95% range for the age at this length</th><td>'+esc(d.lowWeeks)+' to '+esc(d.highWeeks)+' weeks+days ('+num(d.low,2)+' to '+num(d.high,2)+' days)</td></tr>'+
   '<tr><th scope="row">Wider range, using the larger of the two published SDs</th><td>'+(envelope?num(d.envelopeLow,2)+' to '+num(d.envelopeHigh,2)+' days (the SDs differ by '+num(d.sdDisagreement,2)+' days here)':
    'UNKNOWN: this length dates past 105 days, beyond the crown-rump length size equations, so their SD is not computed and no wider range is given')+'</td></tr>'+
   '</tbody></table>'+
   '<p class="explain">From the INTERGROWTH-21st crown-rump length equations (Papageorghiou et al. 2014). The 95% range is where the age of a pregnancy with this length falls in the healthy, well-dated reference population (the published SD of age at this length, times 1.96). It is a reference range, not a confidence interval for one pregnancy. Class B (weak): the two published SD equations disagree slightly, so the wider range is shown '+(envelope?'too':'wherever both can be computed (up to about 94.2 mm)')+'.</p>');
 }else parts.push(refused(d.reason));
 parts.push('</section><section id="volume"><h3>Embryonic volume (Rousian et al. 2010)</h3>');
 const vl=r.volumeFromLength,va=r.volumeFromAge;
 parts.push('<table class="values"><tbody><tr><th scope="row">From the length</th><td>'+
  (vl.ok?'<b>'+sig(vl.cm3)+'</b> cm³':esc(vl.reason))+'</td></tr><tr><th scope="row">From the dated age</th><td>'+
  (va.ok?'<b>'+sig(va.cm3)+'</b> cm³ (at '+num(va.days,2)+' days)':esc(va.reason))+'</td></tr></tbody></table>');
 parts.push('<p class="explain">Two separate published regressions; they need not agree. Each is the mean of its regression only: no residual SD or number of embryos is available here, so <b>no interval is given</b> (class T, transcribed). Ultrasound volumes of living embryos.</p></section>');
 parts.push('<section id="stages"><h3>Carnegie stages 13 to 18: crown-rump length of fixed embryos</h3>');
 const s=r.stages;
 if(!s.ok)parts.push(refused(s.reason));
 else{
  parts.push('<table class="bands"><thead><tr><th scope="col">Stage</th><th scope="col">Embryos measured (n)</th><th scope="col">Mean (mm)</th>'+
   '<th scope="col">95% range for one more embryo (mm)</th><th scope="col">95% CI for the mean (mm)</th><th scope="col">95% CI for the SD (mm)</th><th scope="col">Holds '+esc(r.mm)+' mm?</th></tr></thead><tbody>');
  for(const row of s.rows)parts.push('<tr'+(row.containsLength?' class="holds"':'')+'><td>CS'+esc(row.stage)+'</td><td>'+esc(row.n)+' of '+esc(row.embryos)+'</td><td>'+num(row.mean,2)+
   '</td><td>'+(row.prediction[0]<0?'below 0* ':num(row.prediction[0],2)+' ')+'to '+num(row.prediction[1],2)+'</td><td>'+num(row.meanCi[0],2)+' to '+num(row.meanCi[1],2)+
   '</td><td>'+num(row.sdCi[0],2)+' to '+num(row.sdCi[1],2)+'</td><td>'+(row.containsLength?'yes':'no')+'</td></tr>');
  parts.push('</tbody></table><p class="explain">Santos et al. (eLife 88584): 3 to 6 embryos with a length per stage ("6 of 7" means 6 of the 7 embryos at that stage had one), so every interval is wide on purpose (t and chi-square intervals for small n: with n = 3 the range for one more embryo is about 2.5 times as wide as mean ± 1.96 SD, with n = 4 about 1.8 times). * A lower end below 0 mm is not a possible length: with so few embryos the range is wider than the data can support, so it is shown as "below 0", not as a number. These are <b>fixed specimens</b>: fixation shrinks tissue, so they are not ultrasound lengths. "Holds" lists the stages whose range for one more embryo contains the length; it is <b>not a staging method</b>. Stages '+
   esc(s.uncovered[0])+' to '+esc(s.uncovered[s.uncovered.length-1])+' have no length source here: UNKNOWN.</p>');
 }
 parts.push('</section>');
 return parts.join("");
}

// Typed text -> {ok, values} or {ok:false, reason}; refusals are words, never numbers.
function computeReference(typed,dating,bands){
 const lib=typeof module!=="undefined"?require("./embryo_reference"):{parseLength,referenceValues};
 const parsed=lib.parseLength(typed);
 if(!parsed.ok)return parsed;
 return {ok:true,values:lib.referenceValues(parsed.mm,dating,bands)};
}

if(typeof document!=="undefined"&&document.getElementById("reference-form")){
 const form=document.getElementById("reference-form"),out=document.getElementById("reference-out");
 const dating={crlRange,datingInterval,formatGestation};
 form.addEventListener("submit",event=>{
  event.preventDefault();
  const typed=document.getElementById("crl").value;
  out.innerHTML=renderReference(typed,computeReference(typed,dating,earlyCrlBands));
 });
}
if(typeof module!=="undefined")module.exports={esc,renderReference,computeReference};
