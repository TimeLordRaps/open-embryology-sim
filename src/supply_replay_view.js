"use strict";
const supplySites=["Harbor","Valley","Ridge"];
function mountSupply(input,out,onReplay=()=>{}){
 if(!read("routeInputs").childElementCount)read("routeInputs").innerHTML='<h3>Roads and local inventory</h3><p>Set shipment capacity to zero to close a road. Delays are extra hours in transit.</p>'+
 '<label><input type="checkbox" style="width:auto" id="customStock"> Set opening packs separately for each site</label>'+
 supplySites.map(site=>'<h4>'+site+'</h4><div class="controls">'+
   '<label>Shipment capacity in packs<input type="number" id="cap'+site+'" min="0" max="1000" value="1000"></label>'+
   '<label>Extra travel hours<input type="number" id="road'+site+'" min="0" max="168" value="0"></label>'+
   '<label>Local opening packs<input type="number" id="local'+site+'" min="0" max="1000" value="5" disabled></label></div>').join("");

 const panel=read("supply"),body=read("supplyResults"),save=read("saveSupply");
 panel.hidden=!out?.selected;
 body.replaceChildren();
 save.disabled=true;
 save.onclick=null;
 read("supplyInputs").oninput=null;
 if(panel.hidden){mountDemand();onReplay(null,null);return;}
 function replay(){
   mountDemand();
   save.disabled=true;
   save.onclick=null;
   try{
     const settings=Object.fromEntries(["opening","depot","dispatch"].map(id=>[id,read(id).valueAsNumber]));
     const custom=read("customStock").checked;
     read("opening").disabled=custom;
     settings.routes={};
     if(custom)settings.opening={};
     for(const site of supplySites){
       const field=read("local"+site);
       field.disabled=!custom;
       if(custom)settings.opening[site]=field.valueAsNumber;
       else field.value=read("opening").value;
       settings.routes[site]={capacity:read("cap"+site).valueAsNumber,delay:read("road"+site).valueAsNumber};
     }
     const result=supplyReplay(out.selected,input.lanes,settings);
     body.innerHTML='<p id="supplySummary"><b>'+result.onTime+' on time · '+result.newLate+' newly late · '+result.priorLate+' already late · '+result.unfilled+' unfilled</b></p>'+
     '<p>'+result.lostOnTime+' previously on-time encounters lost their deadline or lack a pack. '+result.remaining+' packs remain at the depot. '+out.unavailable.length+' unassigned encounters excluded.</p>'+
     '<p>Minimum equal opening stock to preserve every assigned start with this depot and dispatch hour · <b id="minimumOpening">'+result.minimumOpening+' packs per site</b>. Existing schedule delays remain.</p><button id="tryMinimum">Try this opening stock</button>'+
     '<p id="allocation">Minimum total opening stock · <b>'+result.minimumTotal+' packs</b> across all sites, '+(3*result.minimumOpening-result.minimumTotal)+' fewer than equal stocking. One feasible split · '+supplySites.map(s=>s+' '+result.allocation[s]).join(' · ')+'.</p><button id="tryAllocation">Try this split</button>'+
     '<div style="overflow:auto"><table><caption>Packs by site · delayed counts postponed blood count starts</caption><thead><tr><th>Site</th><th>Starts before route arrival</th><th>Ship</th><th>Arrival hour</th><th>Used</th><th>Delayed</th><th>Missing</th></tr></thead><tbody>'+
     result.ledger.map(s=>'<tr><td>'+s.site+'</td><td>'+s.beforeDelivery+'</td><td>'+s.ship+'</td><td>'+(s.ship?s.arrival:"—")+'</td><td>'+s.used+'</td><td>'+s.delayed+'</td><td>'+s.missing+'</td></tr>').join("")+
     '</tbody></table></div><details><summary>Encounter timing in hours</summary><table><thead><tr><th>Case</th><th>Site</th><th>Planned start</th><th>Actual start</th><th>All results</th><th>Due</th><th>Status</th></tr></thead><tbody>'+
     result.rows.map(r=>'<tr><td>'+r.caseNumber+'</td><td>'+r.site+'</td><td>'+r.planned+'</td><td>'+(r.start??"—")+'</td><td>'+(r.complete??"—")+'</td><td>'+r.due+'</td><td>'+r.status+'</td></tr>').join("")+'</tbody></table></details>';
     read("tryMinimum").onclick=()=>{read("customStock").checked=false;read("opening").value=result.minimumOpening;replay();};
     read("tryAllocation").onclick=()=>{
       read("customStock").checked=true;
       for(const site of supplySites)read("local"+site).value=result.allocation[site];
       replay();
     };
     save.onclick=()=>{
       const record={version:"0.19.0",scope:"Fictional pack replay",input,settings,selected:out.selected,excluded:out.unavailable,result};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="pack-replay.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     onReplay(settings,result);
     mountDemand(input,out,settings,result);
     save.disabled=false;
   }catch(error){body.textContent=error.message;onReplay(null,null);}
 }
 read("supplyInputs").oninput=replay;
 replay();
}
