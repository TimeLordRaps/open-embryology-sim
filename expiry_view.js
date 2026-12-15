"use strict";
function mountExpiry(context,report){
 const panel=read("expiryPanel"),body=read("expiryResults"),save=read("saveExpiry");
 mountStorage();
 panel.hidden=!context;
 read("expiryControls").oninput=null;
 body.replaceChildren();save.disabled=true;save.onclick=null;
 if(!context)return;
 function update(){
   mountStorage();
   save.disabled=true;save.onclick=null;
   const old=read("expiryScenario")?.value??"0";
   try{
     const life=Object.fromEntries(["local","depot","fresh"].map(k=>[k,read(k+"Life").valueAsNumber]));
     const result=expirationReplay(context,report,life);
     body.innerHTML='<div style="overflow:auto"><table><caption>Replenished schedule · unlimited lifetime → selected lifetimes</caption><thead><tr><th>Scenario</th><th>Unfilled</th><th>Delayed</th><th>Expired packs</th></tr></thead><tbody id="expiryRows">'+
       result.rows.map(r=>'<tr><td>'+r.label+'</td><td>'+r.originalMissing+' → '+r.missing+'</td><td>'+r.originalDelayed+' → '+r.delayed+'</td><td>'+(r.expiredDepot+r.transit+r.expiredSites)+'</td></tr>').join("")+
       '</tbody></table></div><label>Inventory audit <select style="max-width:100%" id="expiryScenario">'+result.rows.map((r,i)=>'<option value="'+i+'">'+r.label+'</option>').join("")+'</select></label><div id="expiryAudit"></div>';
     const comparison=compareExpiration(context,report,life);
     body.insertAdjacentHTML("beforeend",shipmentComparison(comparison));
     function show(){
       showAdaptiveAudit(comparison,read("expiryScenario").value);
       const r=result.rows[read("expiryScenario").value];
       read("expiryAudit").innerHTML='<p>Through hour '+r.horizon+' · '+r.total+' packs received including opening stock · '+r.used+' used · '+(r.unusedDepot+r.unusedSites)+' still usable.</p>'+
         '<p>Expired at depot · '+r.expiredDepot+'<br>Expired in transit · '+r.transit+'<br>Expired at sites · '+r.expiredSites+'</p>'+
         '<div style="overflow:auto"><table><thead><tr><th>Site</th><th>Unsent</th><th>Used</th><th>Expired here</th><th>Usable here</th><th>Unfilled</th></tr></thead><tbody>'+
         r.sites.map(s=>'<tr><td>'+s.site+'</td><td>'+s.notSent+'</td><td>'+s.starts.length+'</td><td>'+s.expired+'</td><td>'+s.unused+'</td><td>'+s.unfilled+'</td></tr>').join("")+'</tbody></table></div>';
     }
     if(result.rows[old])read("expiryScenario").value=old;
     read("expiryScenario").onchange=show;show();
     save.onclick=()=>{
       const record={version:"0.27.0",scope:"Fictional expiration comparison",context,report,result,comparison};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="expiry-replay.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     mountStorage(context,report,comparison);
     save.disabled=false;
   }catch(error){body.textContent=error.message;}
 }
 read("expiryControls").oninput=update;update();
}

function shipmentComparison(comparison){
 const {fixed,adaptive,changes}=comparison;
 return '<h3>Can revised shipments prevent shortages?</h3>'+
 '<p>Keep both initial trips, stock and review hours fixed. At each later review, send packs only when replaying the visible queue predicts additional starts before expiration. This rule can redistribute shortages across sites.</p>'+
 '<div style="overflow:auto"><table><caption>Fixed → revised shipments · request counts</caption><thead><tr><th>Scenario</th><th>Unfilled</th><th>Gained starts</th><th>Lost starts</th><th>Longer waits</th><th>Shorter waits</th></tr></thead><tbody id="adaptiveRows">'+
 changes.map((r,i)=>'<tr><td>'+r.label+'</td><td>'+fixed.rows[i].missing+' → '+adaptive.rows[i].missing+'</td><td>'+r.gained+'</td><td>'+r.lost+'</td><td>'+r.longer+'</td><td>'+r.shorter+'</td></tr>').join("")+
 '</tbody></table></div><div id="adaptiveAudit"></div>'+
 '<details><summary>Review assumptions</summary><p>Only requests eligible through the review hour enter the projection. Earlier deliveries in transit count toward coverage. Depot lots are considered in order of expiration. Sites compete by the eligibility hour of the next uncovered request, then ledger order. Each route shares one capacity limit across all trips. A pack must remain usable at arrival and projected start. No additional trips occur after the last review.</p>'+
 '<p>Coverage is cumulative. It includes requests already started and those projected to start with committed packs. A later review can change projected timing. Both policies use a common audit hour allowing for travel after the final review. The original fixed replay above can have an earlier inventory cutoff. This heuristic has no established optimality.</p></details>';
}
function showAdaptiveAudit(comparison,i){
 const r=comparison.adaptive.rows[i],prior=comparison.fixed.rows[i];
 const waste=row=>row.expiredDepot+row.transit+row.expiredSites;
 read("adaptiveAudit").innerHTML='<h4>'+r.label+' · revised shipment history</h4>'+
 '<p>Through hour '+r.horizon+' · '+r.total+' packs per policy. Used '+prior.used+' → '+r.used+'. Expired '+waste(prior)+' → '+waste(r)+'. Still usable '+(prior.unusedDepot+prior.unusedSites)+' → '+(r.unusedDepot+r.unusedSites)+'.</p>'+
 '<div style="overflow:auto;max-height:25rem"><table><caption>Requests and packs at each review</caption><thead><tr><th>Hour</th><th>Site</th><th>Visible</th><th>Covered before</th><th>Sent</th><th>Arrival</th><th>Route capacity left</th><th>Usable depot after review</th></tr></thead><tbody id="adaptiveHistory">'+
 r.decisions.map(d=>d.sites.map(s=>'<tr><td>'+d.hour+'</td><td>'+s.site+'</td><td>'+s.visible+'</td><td>'+s.before+'</td><td>'+s.sent+'</td><td>'+(s.sent?s.arrival:"—")+'</td><td>'+s.routeRemaining+'</td><td>'+d.usableDepot+'</td></tr>').join("")).join("")+'</tbody></table></div>';
}
