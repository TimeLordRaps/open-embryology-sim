"use strict";
const byId=id=>document.getElementById(id);
const value=id=>byId(id).value;
const current=()=>cases[Number(value("patient"))];
const params=new URLSearchParams(location.search);
byId("patient").value=params.get("case")==="0"?"0":"1";
byId("metric").innerHTML=measurements.map(m=>'<option>'+m+'</option>').join("");
let schedules;
const histories=cases.map(c=>c.visits.map(()=>({...firstPlan})));
function plans(){return histories[Number(value("patient"))];}
function showPlan(){
 const config=plans()[Number(value("visit"))];
 for(const [key,v] of Object.entries(config))byId(key).value=v??"";
}
function readPlan(){
 return {mode:value("mode"),origin:value("origin"),count:Number(value("count")),starts:Number(value("starts")),
   outage:value("outage")||null,budget:Number(value("budget")),hold:Number(value("hold")),bloodHold:Number(value("bloodHold"))};
}
function dateLabel(t){
 return t===null?"—":"Week "+Math.floor(t/168)+" · hour "+t%168;
}
function bloodPanel({maternal}){
 const {rows,source}=maternal;
 const latest=rows.at(-1);
 const x=w=>44+(w-12)*17,y=v=>200-(v-95)*4;
 const curve=i=>maternalReference.map((r,j)=>x(j+14)+","+y(r[i]));
 const dots=rows.filter(r=>r.observed!==null).map(r=>'<circle cx="'+x(r.week)+'" cy="'+y(r.observed)+'" r="5" fill="#ffc289"/>').join("");
 const graph='<svg role="img" aria-label="Maternal hemoglobin in grams per litre by gestational week" viewBox="0 0 550 247" fill="#bed0cf">'+
 [100,110,120,130,140].map(v=>'<path stroke="#365359" d="M44 '+y(v)+'h476"/><text x="4" y="'+(y(v)+5)+'">'+v+'</text>').join("")+
 '<polygon fill="#70cfe6" opacity=".22" points="'+curve(0).concat(curve(2).reverse()).join(" ")+'"/>'+
 '<polyline fill="none" stroke="#70cfe6" stroke-width="3" points="'+curve(1).join(" ")+'"/>'+
 '<path stroke="#eef" stroke-dasharray="4 4" d="M'+x(latest.week)+' 14v188"/>'+dots+
 [12,16,20,24,28,32,36,40].map(w=>'<text text-anchor="middle" x="'+x(w)+'" y="222">'+w+'</text>').join("")+
 '<text x="205" y="244">Gestational week</text></svg>';
 return '<main><section id="bloodPanel"><small>MATERNAL BLOOD COUNT · <span id="bloodStatus">'+latest.status+'</span></small>'+
 '<h2>Hemoglobin · grams per litre</h2>'+graph+
 '<p>Gold dots are released fictional maternal readings. Blue shows the published median and 10th to 90th percentiles for exact weeks 14–40. The dotted line marks this visit.</p>'+
 '<a href="'+source+'" target="_blank" rel="noopener">Ohuma and colleagues · Table 3</a></section>'+
 '<section><h2>Blood report history</h2><table><caption>Concentrations in grams per litre</caption><thead><tr><th>Week</th><th>Release</th><th>Status</th><th>Reading</th><th>Median</th></tr></thead><tbody id="bloodRows">'+
 rows.map(r=>'<tr><td>'+r.week+'</td><td>'+dateLabel(r.release)+'</td><td>'+r.status+'</td><td>'+(r.observed??"—")+'</td><td>'+(r.reference?.[1]??"—")+'</td></tr>').join("")+
 '</tbody></table><p>Reference values describe a population. They are separate from fetal measurements and do not define a diagnosis. The report hold applies after service completion.</p></section></main>';
}
function historyPanel(record){
 return '<section><h2>Ultrasound history</h2><p>Clock · '+dateLabel(record.absoluteHour)+'. Release times include any report hold. Hours count from the start of each week.</p><table><thead><tr><th>Visit week</th><th>Expected release</th><th>Status now</th><th>Millimetres</th></tr></thead><tbody id="visitHistory">'+
 record.timeline.map(r=>'<tr><td>'+r.week+'</td><td>'+dateLabel(r.release)+'</td><td>'+r.status+'</td><td>'+(r.observed??"—")+'</td></tr>').join("")+'</tbody></table></section>';
}
function visits(index){
 byId("visit").innerHTML=current().visits.map(([week],i)=>'<option value="'+i+'">Week '+week+'</option>').join("");
 byId("visit").selectedIndex=Number.isInteger(index)&&index>=0&&index<current().visits.length?index:2;
}
function reportTimes(){
 const scanTime=s=>s.items.find(j=>j.name==="Ultrasound").finish;
 const a=scanTime(schedules.queued),b=scanTime(schedules.best);
 return '<p id="times">Ultrasound service completion · separate plans at hour '+a+', joint search at hour '+b+'.</p>';
}
function serviceTracks(snapshot){
 if(!snapshot.services.length)return "<p>No complete assignment within the selected budget and availability. Earlier readings remain available.</p>";
 return reportTimes()+'<p>Bars run from service start to service completion. The gold line is the current hour.</p>'+snapshot.services.map(s=>
   '<div class="row"><b>'+s.name+' · '+s.site+'</b><small>'+s.status+' · hours '+s.start+'–'+s.finish+'</small></div>'+
   '<div class="track"><span style="left:'+100*s.start/48+'%;width:'+100*(s.finish-s.start)/48+'%"></span><i style="left:'+100*snapshot.hour/48+'%"></i></div>').join("");
}
function revisions(s){
 if(!s.revisions.length)return "";
 return '<h3>How the mean changed</h3><table id="revisions"><caption>Same projected weeks · millimetres</caption><thead><tr><th>Week</th><th>Before</th><th>After</th><th>Change</th></tr></thead><tbody>'+
   s.revisions.map(r=>'<tr><td>'+r.week+'</td><td>'+r.before.toFixed(2)+'</td><td>'+r.after.toFixed(2)+'</td><td>'+(r.change>0?"+":"")+r.change.toFixed(2)+'</td></tr>').join("")+'</tbody></table><p>The simulation changed because a new reading became available. This does not establish a change in health.</p>';
}
function projection(s){
 const anchor=s.anchor;
 if(!anchor)return '<p>No released measurement yet. No projection.</p>';
 return '<p id="anchor">Starting from week '+anchor.week+' · '+anchor.observed+' millimetres</p>'+
 '<table><caption>2,000 simulated paths · millimetres</caption><thead><tr><th>Week</th><th>Mean path</th><th>Middle 80%</th></tr></thead><tbody>'+
 s.forecast.map(r=>'<tr><td>'+r.week+'</td><td>'+r.center.toFixed(1)+'</td><td>'+r.low.toFixed(1)+' – '+r.high.toFixed(1)+'</td></tr>').join("")+'</tbody></table>';
}
function redraw(rebuild=false){
 const out=byId("out"),save=byId("save"),next=byId("next");

 save.disabled=next.disabled=true;save.onclick=next.onclick=null;out.replaceChildren();
 try{
   if(rebuild){
     schedules=scheduledVisit(readPlan());
   }
   const index=Number(value("visit")),hour=Number(value("hour"));
   const record=visitRecord(current(),index,value("metric"),hour,plans(),scanReading);
   const s=record.snapshot;
   refreshSavedForecast(record);
   byId("advance").disabled=index===current().visits.length-1;
   byId("now").value=hour;
   byId("back").href="pregnancy.html?case="+value("patient")+"&visit="+index;
   out.innerHTML='<main><section><small>SERVICE CLOCK · 48 HOURS</small><h2>'+s.caseName+' · week '+s.week+'</h2>'+serviceTracks(s)+'</section>'+
     '<section><small>ULTRASOUND · <span id="status">'+s.scanStatus+'</span></small><h2>'+s.metric+'</h2><div id="forecast">'+projection(s)+revisions(s)+'</div></section></main>';
   out.insertAdjacentHTML("beforeend",reviewPanel(record.review,record.timeline)+revisionPanel(record)+bloodPanel(record)+historyPanel(record));
   const events=[...s.services.map(r=>r.finish),...[...record.timeline,...record.maternal.rows].filter(r=>r.release!==null).map(r=>r.release-s.week*168)];
   const upcoming=Math.min(...events.filter(t=>t>hour&&t<=48));
   if(Number.isFinite(upcoming)){
     next.disabled=false;
     next.onclick=()=>{byId("hour").value=upcoming;redraw()};
   }

   save.onclick=()=>{
     const a=document.createElement("a");
     a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}));
     a.download="encounter-snapshot.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   };
   save.disabled=false;
 }catch(error){refreshSavedForecast(null);out.textContent=error.message;}
}
byId("settings").onchange=e=>{
 byId("loadStatus").textContent="";
 if(e.target.id==="patient")visits(0);
 if(["patient","visit"].includes(e.target.id)){
   byId("hour").value=0;
   showPlan();
 }else plans()[Number(value("visit"))]=readPlan();
 redraw(true);
};
byId("advance").onclick=()=>{
 byId("visit").selectedIndex++;
 byId("visit").dispatchEvent(new Event("change",{bubbles:true}));
};
byId("hour").oninput=()=>redraw();
byId("rewind").onclick=()=>{byId("hour").value=0;redraw()};
byId("loadHistory").onchange=async e=>{
 const file=e.target.files[0];
 if(!file)return;
 e.target.value="";
 try{
   if(file.size>65536)throw Error("File exceeds the exercise size limit.");
   const raw=await file.text();
   const saved=restoreVisit(raw,cases,measurements,scanReading);
   const n=cases.findIndex(c=>c.name===saved.snapshot.caseName);
   histories[n]=cases[n].visits.map((_,i)=>saved.plans[i]??{...firstPlan});
   byId("patient").value=n;
   visits(saved.index);
   showPlan();
   byId("hour").value=saved.snapshot.hour;
   byId("metric").value=saved.snapshot.metric;
   redraw(true);
   const version=JSON.parse(raw).version;
   byId("loadStatus").textContent=version==="0.12.0"?"Earlier history matched. Maternal values and projection review are newly simulated.":version==="0.13.0"?"Earlier history matched. Projection review is newly reconstructed.":"Saved history matched local replay.";
 }catch(error){byId("loadStatus").textContent="Could not reproduce this file. Current history retained."}
};
bindForecastControls();
visits(params.has("visit")?Number(params.get("visit")):2);
showPlan();
redraw(true);

