"use strict";
const el=id=>document.getElementById(id);
const lab=document.body.dataset.view==="research";
const names={drift:"Added index points per week",spread:"Range of individual slopes",noise:"Weekly noise range",onset:"Change after week"};
const controls=Object.entries(bounds).map(([key,[min,max]])=>
 '<label class="control">'+names[key]+'<output id="'+key+'Val"></output><input type="range" id="'+key+'" min="'+min+'" max="'+max+'" step="'+(key==="onset"?1:0.05)+'" value="'+defaults[key]+'"></label>').join("");
el("app").innerHTML=`
<h1>${lab?"Research sandbox":"Pregnancy timeline"}</h1>
<p>${lab?"Change one assumption at a time. Each experiment uses the baseline’s random draws.":"Replay fictional encounters. Each visit reveals only the records available by that week."} No patient data, diagnosis or treatment predictions.</p>
<section class="row"><label>Case <select id="person"><option value="0">Aster</option><option value="1">Clover</option></select></label>
<label>Encounter <select id="visit"></select></label><button id="next">Next visit →</button>
<a id="other"></a>${lab?"":'<a id="replayLink">Replay result timing</a>'}</section>
<main><div class="stack"><section><small>ILLUSTRATIVE INDEX · UNITLESS</small>
<h2 id="title"></h2><div id="plot"></div><p>White dots show fictional scan readings. Green shows the baseline median and middle 80% of simulated paths.${lab?" Gold shows the experiment.":""} The dotted line marks the current visit.</p>
<div id="summary" aria-live="polite"></div></section>
<section><small>PAST VISITS ONLY</small><h2>Replay check</h2><div id="replay"></div><p>Each prediction stops reading records before the measured week. Errors are absolute differences in index points. Adjusting controls after seeing results is exploratory.</p></section><section id="challengeCard"><small>SHADOW EXPERIMENT</small><h2>Learn from past errors</h2><div id="scores"></div><p>At each scan, compare two rules using only earlier errors. The fixed slope adds one point a week. The observed slope follows prior scans. Ties favor the observed slope. This experiment never changes the main model.</p></section><section><h2>Encounter history</h2><table><thead><tr><th>Week</th><th>Scan index</th><th>Blood report</th></tr></thead><tbody id="history"></tbody></table></section></div>
<div class="stack">
${lab?`<section><h2>Model controls</h2>${controls}<button id="reset">Reset assumptions</button> <button id="save">Export comparison</button><hr><h2>Repeat the experiment</h2><p>Run new paired random seeds until stopped. The range below measures variation between runs of the same model. Export keeps the latest 500 pairs. Changing controls clears the loop.</p><button id="loop">Start loop</button><p id="runs"></p></section>`:
`<section><small>FICTIONAL CLINICIAN NOTES</small><h2>Differential review</h2><div id="notes"></div></section>
<section><h2>Diagnostic access</h2><p>Local catalog before outages</p><div class="row"><select aria-label="Site" id="site">${Object.keys(sites).map(s=>'<option>'+s+'</option>').join("")}</select>
<label>Window <select id="hours"><option>8</option><option selected>24</option><option>48</option></select> hours</label></div>
<table><thead><tr><th>Resource</th><th>Cost</th><th>Hours</th><th>Status</th></tr></thead><tbody id="access"></tbody></table>
<p>Fictional cost units, lowest first. Resources answer different questions. Ordering does not indicate clinical priority.</p></section>`}
<section><h2>What changes the curves?</h2><p>Only scan index values anchor the model. Missing scans leave the previous projection in place. Blood report status and review notes are context only. These spreads come from invented assumptions and have no established clinical coverage.</p></section></div></main>`;
const query=new URLSearchParams(location.search);
el("person").value=query.get("case")==="1"?"1":"0";
let comparison,timer;
function stopLoop(){
 clearTimeout(timer);timer=null;
 if(lab)el("loop").textContent="Start loop";
}
function repeat(){
 if(timer){stopLoop();return}
 const snapshot=comparison;
 snapshot.repeats=[];snapshot.runCount=0;
 el("loop").textContent="Stop loop";
 let low=Infinity,high=-Infinity;
 function step(){
   if(comparison!==snapshot)return;
   const seed=snapshot.seed+(++snapshot.runCount);
   const p={...person(),seed};
   const baseline=simulate(p,snapshot.index).band.at(-1)[2];
   const trial=simulate(p,snapshot.index,2000,snapshot.settings).band.at(-1)[2];
   const delta=trial-baseline;
   snapshot.repeats.push({seed,baseline,trial,delta});
   if(snapshot.repeats.length>500)snapshot.repeats.shift();
   low=Math.min(low,delta);high=Math.max(high,delta);
   snapshot.deltaRange=[low,high];
   el("runs").textContent=snapshot.runCount+" paired runs · week 40 median change range "+low.toFixed(3)+" to "+high.toFixed(3)+" points";
   timer=setTimeout(step,500);
 }
 step();
}
function person(){return cases[Number(el("person").value)]}
function visits(index){
 el("visit").innerHTML=person().visits.map(([w],i)=>'<option value="'+i+'">Week '+w+'</option>').join("");
 el("visit").selectedIndex=[0,1,2,3].includes(index)?index:0;
 render();
}
function chart(base,experiment){
 const x=w=>42+(w-12)*18,y=v=>268-v*4;
 const dot=(w,v)=>x(w)+","+y(v);
 function curve(data,color){
  const points=k=>data.band.map(row=>dot(row[0],row[k]));
  return '<polygon fill="'+color+'" opacity=".2" points="'+points(1).concat(points(3).reverse()).join(" ")+'"/><polyline fill="none" stroke="'+color+'" stroke-width="3" points="'+points(2).join(" ")+'"/>';
 }
 return '<svg role="img" aria-label="Synthetic index by pregnancy week" viewBox="0 0 570 315" fill="#d1e6df">'+
 [0,15,30,45,60].map(v=>'<path stroke="#365359" d="M42 '+y(v)+'h504"/><text x="8" y="'+(y(v)+5)+'">'+v+'</text>').join("")+
 [12,16,20,24,28,32,36,40].map(w=>'<text text-anchor="middle" x="'+x(w)+'" y="292">'+w+'</text>').join("")+
 '<text x="265" y="313">Week</text><path stroke="white" stroke-dasharray="4 5" d="M'+x(base.now)+' 12v256"/>'+
 curve(base,"#83e6c1")+(lab?curve(experiment,"#ffb657"):"")+
 base.history.filter(v=>v[1]!==null).map(([w,v])=>'<circle fill="white" cx="'+x(w)+'" cy="'+y(v)+'" r="5"/>').join("")+'</svg>';
}
function render(){
 stopLoop();if(lab)el("runs").textContent="";
 if(!lab && el("growth"))syncGrowth();
 const index=el("visit").selectedIndex;
 const base=simulate(person(),index);
 const settings={...defaults};
 if(lab)for(const key of Object.keys(settings)){
   settings[key]=Number(el(key).value);el(key+"Val").value=settings[key];
 }
 const trial=lab?simulate(person(),index,2000,settings):base;
 el("next").disabled=index===person().visits.length-1;
 el("other").href=(lab?"pregnancy":"research")+".html?case="+el("person").value+"&visit="+index;
 if(!lab)el("replayLink").href="encounter.html?case="+el("person").value+"&visit="+index;
 el("other").textContent=lab?"Back to timeline":"Experiment with this case";
 el("title").textContent="Week "+base.now+" · 2,000 paths per run";
 el("plot").innerHTML=chart(base,trial);
 const last=base.band.at(-1),alt=trial.band.at(-1);
 el("summary").innerHTML="Week 40 median · <strong>"+last[2].toFixed(2)+"</strong>"+(lab?' → <strong class="warn">'+alt[2].toFixed(2)+'</strong><br>Change in index points · '+(alt[2]-last[2]).toFixed(2):"");
 el("history").innerHTML=base.history.map(([w,v,b])=>'<tr><td>'+w+'</td><td>'+(v??"Missing")+'</td><td>'+b+'</td></tr>').join("");
 el("challengeCard").hidden=!lab;
 const shadow=challenge(person(),index);
 el("scores").innerHTML=shadow.length?`<table><thead><tr><th>Week</th><th>Earlier choice</th><th>Prediction</th><th>Error</th></tr></thead><tbody>${shadow.map(s=>`<tr><td>${s.week}</td><td>${s.selected}</td><td>${s.prediction.toFixed(2)}</td><td>${s.error.toFixed(2)}</td></tr>`).join("")}</tbody></table>`:"Advance to the next scan to score both rules.";
 const baselineScores=replay(person(),index);
 const trialScores=lab?replay(person(),index,settings):baselineScores;
 el("replay").innerHTML=baselineScores.length ? `<table><thead><tr><th>Weeks</th><th>Observed</th><th>Prior median</th><th>Error</th>${lab?"<th>Trial error</th>":""}</tr></thead><tbody>${baselineScores.map((s,i)=>`<tr><td>${s.from} → ${s.week}</td><td>${s.observed}</td><td>${s.median.toFixed(2)}</td><td>${s.error.toFixed(2)}</td>${lab?"<td>"+trialScores[i].error.toFixed(2)+"</td>":""}</tr>`).join("")}</tbody></table>` : "Awaiting a later scan.";
 if(lab){
   comparison={version:"0.2.0",scope:"Fictional index only",name:person().name,seed:person().seed,index,defaults,settings,base,trial,baselineScores,trialScores,shadow};
 }else{
   el("notes").innerHTML=base.history.map(v=>'<p>Week '+v[0]+' · '+v[3]+'</p>').join("");
   if(el("network"))drawAccess();
 }
}
el("next").onclick=()=>{el("visit").selectedIndex++;render()};
el("person").onchange=()=>visits(0);
el("visit").onchange=render;
if(lab){
 for(const key of Object.keys(defaults))el(key).oninput=render;
 el("loop").onclick=repeat;
 el("reset").onclick=()=>{for(const k of Object.keys(defaults))el(k).value=defaults[k];render()};
 el("save").onclick=()=>{
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(comparison,null,2)],{type:"application/json"}));
  a.download="synthetic-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
}
visits(Number(query.get("visit")));





if(!lab){mountGrowth();mountAccess();}


