"use strict";
function mountReplenishment(context,initial){
 const panel=read("replenishPanel"),body=read("replenishResults"),save=read("saveReplenish");
 mountExpiry();
 publishBloodReviews(null,null);
 panel.hidden=!context;
 body.replaceChildren();save.disabled=true;save.onclick=null;
 read("replenishControls").oninput=null;
 if(!context)return;
 function update(){
   mountExpiry();
   save.disabled=true;save.onclick=null;
   const selected=read("reviewScenario")?.value??"0";
   try{
     const options=Object.fromEntries(["rounds","intervalHours","delivery","deliveryRound"].map(k=>[k==="intervalHours"?"interval":k,read(k).valueAsNumber]));
     const report=replenish(context,initial.percent,initial.lag,options);
     body.innerHTML='<p id="reviewTiming">Second dispatch at hour '+report.secondHour+'. Reviews end at hour '+(report.secondHour+options.interval*options.rounds)+'. '+(options.deliveryRound>options.rounds?'The replenishment falls outside the review window.':'The depot receives '+options.delivery+' additional packs at hour '+(report.secondHour+options.interval*options.deliveryRound)+'.')+'</p>'+
       '<div style="overflow:auto"><table><caption>Two trips → repeated reviews → reviews with new stock</caption><thead><tr><th>Scenario</th><th>Unfilled</th><th>Delayed starts</th></tr></thead><tbody id="replenishRows">'+
       report.rows.map(r=>'<tr><td>'+r.label+'</td><td>'+r.initialMissing+' → '+r.existing.missing+' → '+r.resupplied.missing+'</td><td>'+r.initialDelayed+' → '+r.existing.delayed+' → '+r.resupplied.delayed+'</td></tr>').join("")+
       '</tbody></table></div><label>Inspect reviews with new stock <select style="max-width:100%" id="reviewScenario">'+report.rows.map((r,i)=>'<option value="'+i+'">'+r.label+'</option>').join("")+'</select></label><div id="reviewLog"></div>';
     function show(){
       const row=report.rows[read("reviewScenario").value].resupplied;
       read("reviewLog").innerHTML='<p>Final inventory · '+row.depot+' at depot · '+row.unused+' unused at sites</p>'+
         '<div style="overflow:auto;max-height:25rem"><table><caption>Visible requests and packs at each review</caption><thead><tr><th>Hour</th><th>Site</th><th>Visible</th><th>Committed</th><th>In transit</th><th>Needed</th><th>Sent</th><th>Arrival hour</th><th>Depot after review</th></tr></thead><tbody>'+
         row.history.map(h=>h.records.map(s=>'<tr><td>'+h.hour+'</td><td>'+s.site+'</td><td>'+s.visible+'</td><td>'+s.committed+'</td><td>'+s.inTransit+'</td><td>'+s.need+'</td><td>'+s.sent+'</td><td>'+(s.arrival??"—")+'</td><td>'+h.depot+'</td></tr>').join("")).join("")+'</tbody></table></div>';
     }
     if(report.rows[selected])read("reviewScenario").value=selected;
     read("reviewScenario").onchange=show;show();
     save.onclick=()=>{
       const record={version:"0.25.0",scope:"Fictional repeated reviews",context,report};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="replenishment.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     publishBloodReviews(context,report);
     mountExpiry(context,report);
     save.disabled=false;
   }catch(error){publishBloodReviews(null,null);body.textContent=error.message;}
 }
 read("replenishControls").oninput=update;update();
}
