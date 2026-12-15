"use strict";
function mountDispatch(context){
 const panel=read("dispatchPanel"),save=read("saveDispatch"),body=read("dispatchResults");
 mountReplenishment();
 panel.hidden=!context;
 read("dispatchControls").oninput=null;
 save.disabled=true;save.onclick=null;body.replaceChildren();
 if(!context)return;
 function refresh(){
   mountReplenishment();
   save.disabled=true;save.onclick=null;
   try{
     const report=stagedReplay(context,read("holdPercent").valueAsNumber,read("dispatchGap").valueAsNumber);
     const leftovers=report.percent?stagedReplay(context,0,report.lag):report;
     const first=report.rows[0].plan;
     body.innerHTML='<p id="reserveSummary">At hour '+report.decision+', '+first.reserve+' depot packs are available for the second dispatch, including any stock left over from the original plan.</p>'+
       '<div style="overflow:auto"><table><caption>One dispatch → send leftovers only → selected holdback</caption><thead><tr><th>Scenario</th><th>Unfilled</th><th>Delayed starts</th><th>Gained start</th><th>Lost start</th><th>Longer wait</th><th>Shorter wait</th></tr></thead><tbody id="dispatchRows">'+
       report.rows.map((r,i)=>'<tr><td>'+r.label+'</td><td>'+r.originalMissing+' → '+leftovers.rows[i].missing+' → '+r.missing+'</td><td>'+r.originalDelayed+' → '+leftovers.rows[i].delayed+' → '+r.delayed+'</td><td>'+r.gained+'</td><td>'+r.lost+'</td><td>'+r.longer+'</td><td>'+r.shorter+'</td></tr>').join("")+
       '</tbody></table></div><h3>Shipment records</h3>'+
       report.rows.map(r=>'<details><summary>'+r.label+' · '+r.plan.remaining+' packs left at depot</summary><div style="overflow:auto"><table><caption>Requests visible at dispatch and inventory in packs</caption><thead><tr><th>Site</th><th>Visible</th><th>First</th><th>Second</th><th>Second arrival hour</th><th>Unused at site</th><th>Unfilled</th></tr></thead><tbody>'+
       r.plan.sites.map(s=>'<tr><td>'+s.site+'</td><td>'+s.visible+'</td><td>'+s.first+'</td><td>'+s.second+'</td><td>'+(s.second?s.secondArrival:"—")+'</td><td>'+s.unused+'</td><td>'+s.unfilled+'</td></tr>').join("")+'</tbody></table></div></details>').join("");
     save.onclick=()=>{
       const a=document.createElement("a");
       const record={version:"0.24.0",scope:"Fictional staged supply replay",context,report,leftovers};
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="dispatch-comparison.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     mountReplenishment(context,report);
     save.disabled=false;
   }catch(error){body.textContent=error.message;}
 }
 read("dispatchControls").oninput=refresh;refresh();
}
