"use strict";
// Pairwise percentage limits of agreement from Sarris et al. (2012), not single-reading errors. The
// journal's reuse terms are unknown, so the limits are not redistributed: the user transcribes them
// from their own copy into data/derived/sarris_limits.js (docs/obtaining_data.md), pinned by digest.
// Node: LocalDataMissing when absent. Browser: null, and the panel says so.
function repeatLimitsValue(){
 return typeof module!=="undefined"&&typeof require==="function"?require("./derived").derived("sarris_limits.js"):
   derived("sarris_limits.js",typeof sarrisLimits==="undefined"?undefined:sarrisLimits);
}
function repeatExperiment(metric,history,observer,changes){
 const repeatLimits=repeatLimitsValue();
 if(!repeatLimits)throw RangeError("Repeat-reading limits not included (data/derived/sarris_limits.js)");
 if(!Object.hasOwn(repeatLimits,metric)||!["same","different"].includes(observer))
   throw RangeError("Unknown metric or observer");
 const limit=repeatLimits[metric][observer];
 let previous=0;
 const scans=[];
 for(const {week,observed} of history){
   if(!Number.isInteger(week)||week<=previous)throw RangeError("Invalid encounter sequence");
   previous=week;
   if(observed===null)continue;
   if(week<14||week>41||!Number.isFinite(observed)||observed<=0)
     throw RangeError("Reading outside exercise scope");
   const setting=Object.hasOwn(changes,week)?changes[week]:0;
   if(!Number.isFinite(setting)||Math.abs(setting)>1)throw RangeError("Invalid repeat setting");
   const shift=observed*setting*limit/100;
   scans.push({week,observed,setting,shift,repeat:observed+shift});
 }
 if(Object.keys(changes).some(k=>!scans.some(s=>String(s.week)===k)))
   throw RangeError("Unknown scan");
 const rates=scans.slice(1).map((s,i)=>{
   const a=scans[i],elapsed=s.week-a.week;
   return {start:a.week,end:s.week,original:(s.observed-a.observed)/elapsed,
     repeat:(s.repeat-a.repeat)/elapsed,change:(s.shift-a.shift)/elapsed};
 });
 return {metric,observer,limit,scans,rates,anchorShift:scans.at(-1)?.shift??null};
}
if(typeof module!=="undefined")module.exports={repeatExperiment};

function mountRepeat(section){
 const panel=document.createElement("section");
 panel.id="repeatPanel";
 panel.innerHTML=`<small>MEASUREMENT SENSITIVITY · FICTIONAL SCANS</small>
 <h2>What if a scan were read again?</h2>
 <label>Repeat reading <select id="observer"><option value="same">Same observer</option><option value="different">Different observer</option></select></label>
 <p id="limit"></p>
 <div id="repeatInputs"></div>
 <div id="repeatResults" aria-live="polite"></div>
 <div class="row"><button id="clearRepeat">Reset readings</button><button id="saveRepeat">Export experiment</button></div>
 <details><summary>How to interpret this experiment</summary>
 <p><a href="https://pubmed.ncbi.nlm.nih.gov/22535628/" target="_blank" rel="noopener">Sarris and colleagues</a> report 95% limits of agreement for differences between readings. These do not bound the error of a single scan or identify true size. The sliders use each fictional reading as the percentage denominator, an illustrative scaling choice.</p>
 <p>Shifting a shared reading changes both neighboring rates in opposite directions. Only the last available reading affects the starting size of future paths. The original readings and simulation remain unchanged. The experiment resets when the case, encounter, measurement or observer changes.</p></details>`;
 section.after(panel);
 el("observer").onchange=()=>{panel.dataset.key="";drawGrowth()};
 el("clearRepeat").onclick=()=>{panel.dataset.key="";drawGrowth()};
}
function drawRepeat(metric,history,seed){
 const panel=el("repeatPanel"),observer=el("observer").value;
 if(!derivedReady(panel,{"sarris_limits.js":typeof sarrisLimits==="undefined"?undefined:sarrisLimits},"Repeat-reading limits")){
   for(const id of ["observer","clearRepeat","saveRepeat"])el(id).disabled=true;
   return;
 }
 const key=JSON.stringify([metric,history,seed,observer]);
 if(panel.dataset.key===key)return;
 panel.dataset.key=key;
 const changes={};
 const initial=repeatExperiment(metric,history,observer,changes);
 el("limit").textContent=metric+" · sliders span ±"+initial.limit.toFixed(1)+"% of each fictional reading.";
 el("repeatInputs").innerHTML=initial.scans.map(s=>`<label class="control">Week ${s.week} · ${s.observed} millimetres<output id="reading${s.week}"></output><input type="range" min="-1" max="1" step="0.01" value="0" id="adjust${s.week}"></label>`).join("");
 const formatter=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2,signDisplay:"exceptZero"});
 const signed=n=>formatter.format(n);
 function update(){
   const result=repeatExperiment(metric,history,observer,changes);
   for(const s of result.scans)el("reading"+s.week).value=s.repeat.toFixed(2)+" millimetres";
   const empty=result.anchorShift===null;
   el("saveRepeat").disabled=el("clearRepeat").disabled=empty;
   el("repeatResults").innerHTML=empty?"<p>No reading available at this encounter.</p>":
     (result.rates.length?`<table><caption>Growth rates · millimetres per week</caption><thead><tr><th>Weeks</th><th>Original</th><th>Repeat</th><th>Change</th></tr></thead><tbody>${result.rates.map(r=>'<tr><td>'+r.start+'–'+r.end+'</td><td>'+r.original.toFixed(2)+'</td><td>'+r.repeat.toFixed(2)+'</td><td>'+signed(r.change)+'</td></tr>').join("")}</tbody></table>`:"<p>Another available scan is needed to compare rates.</p>")+
     '<p id="anchorShift">With identical growth increments, future sizes would shift by '+signed(result.anchorShift)+' millimetres. The simulated range width stays unchanged.</p>';
   el("saveRepeat").onclick=()=>{
     const record={version:"0.6.0",scope:"Fictional sensitivity exercise only",source:"https://pubmed.ncbi.nlm.nih.gov/22535628/",
       units:{measurements:"millimetres",rates:"millimetres per week",limit:"percent",setting:"fraction of limit"},
       caseName:person().name,history,changes,result};
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}));
     link.download="repeat-reading.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
   };
 }
 for(const s of initial.scans)el("adjust"+s.week).oninput=e=>{changes[s.week]=Number(e.target.value);update()};
 update();
}

