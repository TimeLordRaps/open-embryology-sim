"use strict";
const earlierPlans=cases.map(person=>person.visits.map(()=>({...firstPlan})));
let priorLoad=0;
function bindEarlierVisits(profile,visit,visits,update){
 const controls=read("priorFields"),message=read("priorMessage");
 function draw(){
   const plans=earlierPlans[profile.selectedIndex];
   const person=cases[profile.selectedIndex];
   controls.innerHTML=person.visits.slice(0,visit.selectedIndex).map(([week],i)=>{
     const p=plans[i];
     function select(key,values){
       return '<select id="prior'+key+i+'" data-visit="'+i+'" data-key="'+key+'">'+
         values.map(v=>'<option'+(p[key]===v?' selected':'')+'>'+v+'</option>').join("")+'</select>';
     }
     return '<h4>Week '+week+' · '+p.origin+' · '+(p.mode==="best"?"Compared routes":"Separate plans")+'</h4><div class="controls">'+
       '<label>Budget in fictional units · 0 removes access'+select("budget",allowedPlans.budget)+'</label>'+
       '<label>Scan hold in weeks'+select("hold",allowedPlans.hold)+'</label>'+
       '<label>Blood report hold in hours'+select("bloodHold",allowedPlans.bloodHold)+'</label></div>';
   }).join("")||"<p>First visit. No earlier reports.</p>";
 }
 controls.oninput=e=>{
   const {visit:i,key}=e.target.dataset;
   earlierPlans[profile.selectedIndex][i][key]=Number(e.target.value);
   priorLoad++;message.textContent="Earlier visit updated.";update();
 };
 read("resetPrior").onclick=()=>{
   priorLoad++;
   earlierPlans[profile.selectedIndex]=cases[profile.selectedIndex].visits.map(()=>({...firstPlan}));
   message.textContent="This history uses default visit plans.";draw();update();
 };
 read("importPrior").onchange=async e=>{
   const file=e.target.files[0],ticket=++priorLoad;
   e.target.value="";
   if(!file)return;
   try{
     if(file.size>1000000)throw Error("Oversize snapshot");
     const raw=await file.text();
     if(ticket!==priorLoad)return;
     const saved=restoreVisit(raw,cases,measurements,scanReading);
     const n=cases.findIndex(c=>c.name===saved.snapshot.caseName);
     earlierPlans[n]=cases[n].visits.map((_,i)=>({...saved.plans[i]??firstPlan}));
     profile.selectedIndex=n;visits();
     visit.selectedIndex=Math.min(saved.index+1,cases[n].visits.length-1);
     read("dimension").value=saved.snapshot.metric;
     message.textContent="Snapshot reproduced. Earlier settings restored. The selected visit uses the surge queue.";
     draw();update();
   }catch{
     if(ticket===priorLoad)message.textContent="Could not reproduce snapshot. History unchanged.";
   }
 };
 draw();
 return draw;
}
function showEarlierVisits(panel,replay){
 if(!replay.earlier.length)return;
 const cell=(r,unit)=>r.observed===null?r.status:r.observed+" "+unit;
 panel.innerHTML='<div style="overflow:auto"><table><caption>Earlier reports at this review</caption><thead><tr><th>Week</th><th>'+replay.choice.metric+'</th><th>Maternal hemoglobin</th></tr></thead><tbody>'+
   replay.earlier.map((r,i)=>'<tr><td>'+r.week+'</td><td>'+cell(r,"millimetres")+'</td><td>'+cell(replay.maternal.rows[i],"grams per litre")+'</td></tr>').join("")+'</tbody></table></div>';
}
