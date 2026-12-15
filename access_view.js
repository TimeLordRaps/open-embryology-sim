"use strict";
function mountAccess(){
 const panel=document.createElement("section");
 panel.id="network";
 const box=el("access").closest("section");
 box.after(panel);
 panel.innerHTML=`<small>FICTIONAL NETWORK · ONE ENCOUNTER</small>
 <h2>Can every result arrive in time?</h2>
 <p>Use the site and time window above. Select services already requested for this exercise. Costs never decide which services to omit.</p>
 <fieldset id="required"><legend>Requested services</legend>${access("Harbor",24).map(s=>
 '<label style="display:block"><input type="checkbox" style="width:auto" checked value="'+s.name+'"> '+s.name+'</label>').join("")}</fieldset>
 <label class="row">Budget in fictional units <input id="budget" type="number" min="0" max="999" required value="40"></label>
 <label class="row">Extra partner delay in hours <input id="delay" type="number" min="0" max="168" required value="0"></label>
 <label class="row">Site outage <select id="outage"><option value="">None</option>${Object.keys(sites).map(s=>'<option>'+s+'</option>').join("")}</select></label>
 <div id="networkResult" aria-live="polite"></div>
 <button id="exportAccess" disabled>Export access exercise</button>
 <details><summary>How the comparison works</summary>
 <p>One origin and at most one partner. Services run in parallel. Partner work includes one shared setup cost and a delay. The last result determines completion. A site outage removes that site’s services, while referral coordination stays available. The local catalog above shows ordinary availability before outages.</p>
 <p>All transport, staffing and permissions are hypothetical. No patient routing, test selection or actual result is generated. These settings persist across visits and do not change the clinical notes.</p></details>`;
 panel.querySelectorAll("input,select").forEach(control=>control.oninput=drawAccess);
 el("site").onchange=el("hours").onchange=drawAccess;
 drawAccess();
}
function drawAccess(){
 const origin=el("site").value,deadline=Number(el("hours").value);
 el("access").innerHTML=access(origin,deadline).map(r=>'<tr><td>'+r.name+'</td><td>'+(r.cost??"—")+'</td><td>'+(r.hours??"—")+'</td><td>'+r.status+'</td></tr>').join("");
 const result=el("networkResult"),save=el("exportAccess");
 save.disabled=true;save.onclick=null;result.replaceChildren();
 try{
   const input={origin,deadline,budget:el("budget").valueAsNumber,delay:el("delay").valueAsNumber,
     outage:el("outage").value||null,required:Array.from(el("required").querySelectorAll(":checked"),x=>x.value)};
   const out=accessPlan(input,access);
   const p=out.selected;
   const quantity=(n,unit)=>n+" "+unit+(n===1?"":"s");
   const totals=plan=>quantity(plan.cost,"unit")+" · "+quantity(plan.ready,"hour");
   const why=out.missing.length?"Unavailable across the network · "+out.missing.join(", "):
     !out.fastest?"No single partner covers the remaining services.":
     out.minimumOnTimeCost===null?"Earliest complete result set is "+quantity(out.fastest.ready-deadline,"hour")+" late.":
     "Lowest timely cost exceeds budget by "+quantity(out.minimumOnTimeCost-input.budget,"unit")+".";
   result.innerHTML='<h3 id="networkStatus" class="'+(p?"":"warn")+'">'+(p?"Lowest timely cost · "+totals(p):"No feasible plan")+'</h3>'+
   (p?'<table><thead><tr><th>Service</th><th>Site</th><th>Cost</th><th>Ready in hours</th></tr></thead><tbody>'+
     p.items.map(s=>'<tr><td>'+s.name+'</td><td>'+s.site+'</td><td>'+s.cost+'</td><td>'+s.ready+'</td></tr>').join("")+
     '</tbody></table><p>Shared setup included in total · '+p.fee+' units</p>':'<p>'+why+'</p>')+
   '<p>Local only · '+(out.local?totals(out.local):'incomplete')+'</p>'+
   (out.frontier.length?'<details><summary>Cost and time tradeoffs</summary><p>Each row covers all requested services. Alternatives may exceed the limits.</p><table><thead><tr><th>Partner</th><th>Units</th><th>Hours</th><th>Limits</th></tr></thead><tbody>'+
     out.frontier.map(f=>'<tr><td>'+(f.partner??"Local only")+'</td><td>'+f.cost+'</td><td>'+f.ready+'</td><td>'+([f.ready>deadline?"Late":"",f.cost>input.budget?"Over budget":""].filter(Boolean).join(", ")||"Within")+'</td></tr>').join("")+
     '</tbody></table></details>':"");
   const record={version:"0.7.0",scope:"Fictional logistics exercise only",caseName:person().name,
     week:person().visits[el("visit").selectedIndex][0],input,out};
   save.onclick=()=>{
     const link=document.createElement("a");
     link.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}));
     link.download="diagnostic-access.json";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
   };
   save.disabled=false;
 }catch(error){result.textContent=error.message;}
}

