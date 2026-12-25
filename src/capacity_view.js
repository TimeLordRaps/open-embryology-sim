"use strict";
const element=id=>document.getElementById(id);
const locations=Object.keys(links);
const services=access("Harbor",24).map(r=>r.name);
const number=id=>element(id).valueAsNumber;
element("lanes").innerHTML=locations.map(site=>'<label>'+site+' <input type="number" min="1" max="4" value="1" id="'+site+'"></label>').join("");
function preset(mode){
 element("count").value="3";
 element("delay").value=0;
 element("outage").value=mode==="loss"?"Ridge":"";
 locations.forEach(site=>element(site).value=1);
 element("cases").innerHTML=[0,1,2,3].map(i=>`<fieldset id="case${i}"><legend>Encounter ${i+1}</legend>
 <label>Origin <select id="origin${i}">${locations.map(site=>'<option>'+site+'</option>').join("")}</select></label>
 <label>Arrival <input type="number" id="arrival${i}" min="0" max="168" value="${mode==="stagger"?i:0}"></label>
 <label>Window <input type="number" id="deadline${i}" min="1" max="168" value="24"></label>
 <label>Budget <input type="number" id="budget${i}" min="0" max="999" value="40"></label><br>
 ${services.map(name=>'<label><input type="checkbox" checked value="'+name+'">'+name+'</label>').join("")}</fieldset>`).join("");
 update();
}
function inputs(){
 const n=Number(element("count").value);
 const cases=[];
 for(let i=0;i<4;i++){
   const box=element("case"+i);
   box.hidden=i>=n;
   if(!box.hidden)cases.push({origin:element("origin"+i).value,arrival:number("arrival"+i),
     deadline:number("deadline"+i),budget:number("budget"+i),
     required:Array.from(box.querySelectorAll(":checked[type=checkbox]"),c=>c.value)});
 }
 return {cases,lanes:Object.fromEntries(locations.map(site=>[site,number(site)])),
   outage:element("outage").value||null,delay:number("delay")};
}
function update(){
 const target=element("result"),save=element("export");
 save.disabled=true;
 save.onclick=null;
 target.replaceChildren();
 try{
   const input=inputs();
   const out=capacityPlan(input,access);
   if(out.unavailable.length){
     target.textContent="No complete comparison. Check service availability and budgets for encounter numbers "+out.unavailable.join(", ")+".";
   }else{
     const {independent,queued,best}=out;
     function card(label,n,cost){
       return '<article>'+label+'<br><strong class="'+(n?"warn":"")+'">'+n+' late</strong><br>'+cost+' cost units</article>';
     }
     target.innerHTML=`<h2>What changes when queues fill?</h2>
     <div class="stats">${card("Planned separately",independent.filter(c=>c.late).length,independent.reduce((a,b)=>a+b.cost,0))}
     ${card("Same plans, shared queues",queued.late,queued.cost)}
     ${card("Joint search",best.late,best.cost)}</div>
     <p id="verdict">${best.maxLate?"No on-time solution within the modeled constraints. Smallest worst delay in hours · "+best.maxLate:"All requested results can meet their deadlines."} Compared ${out.checked} assignments.</p>
     <table><caption>Hours from exercise start</caption><thead><tr><th>Case</th><th>Due</th><th>Queued finish</th><th>Joint finish</th><th>Partner</th></tr></thead><tbody>
     ${best.encounters.map((c,i)=>'<tr><td>'+c.caseNumber+'</td><td>'+c.due+'</td><td class="'+(queued.encounters[i].late?"warn":"")+'">'+queued.encounters[i].complete+'</td><td class="'+(c.late?"warn":"")+'">'+c.complete+'</td><td>'+(c.partner??"Local")+'</td></tr>').join("")}</tbody></table>
     <details><summary>Inspect joint service queues</summary><table><thead><tr><th>Case</th><th>Service</th><th>Site</th><th>Lane</th><th>Eligible</th><th>Start</th><th>Result</th></tr></thead><tbody>
     ${best.encounters.flatMap(c=>c.items.map(j=>'<tr><td>'+j.caseNumber+'</td><td>'+j.name+'</td><td>'+j.site+'</td><td>'+j.lane+'</td><td>'+j.eligible+'</td><td>'+j.start+'</td><td>'+j.finish+'</td></tr>')).join("")}</tbody></table></details>`;
   }
   const record={version:"0.8.0",scope:"Fictional capacity exercise",input,links,
     catalog:Object.fromEntries(locations.map(site=>[site,access(site,168).map(({name,cost,hours})=>({name,cost,hours}))])),out};
   save.onclick=()=>{
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}));
     link.download="capacity-comparison.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
   };
   save.disabled=false;
 }catch(e){target.textContent=e.message}
}
for(const mode of ["reset","stagger","loss"])element(mode).onclick=()=>preset(mode);
document.addEventListener("input",update);
preset("reset");
