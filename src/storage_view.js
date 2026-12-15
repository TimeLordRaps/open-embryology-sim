"use strict";
function mountStorage(context,report,comparison){
 const box=read("storagePanel"),body=read("storageResults"),save=read("saveStorage");
 publishBloodLimits(null);
 mountTransport();
 box.hidden=!context;body.replaceChildren();save.disabled=true;save.onclick=null;
 read("storageControls").oninput=null;
 if(!context)return;
 const sites=context.ledger.map(s=>s.site);
 function update(){
   mountTransport();
   save.disabled=true;save.onclick=null;
   const old=read("storageScenario")?.value??"0";
   try{
     const caps=Object.fromEntries(sites.map(site=>[site,read("space"+site).valueAsNumber]));
     const result=storageReplay(context,comparison,caps);
     const {fixed,adaptive}=result.policies;
     body.innerHTML='<p id="spaceNeeded">Space to accept every delivery across both policies and all listed scenarios · '+sites.map(s=>s+" "+result.minimum[s]).join(" · ")+' packs</p>'+
       '<button id="fitStorage">Try these capacities</button><div style="overflow:auto"><table><caption>Unfilled requests · unrestricted → limited storage</caption><thead><tr><th>Scenario</th><th>Fixed</th><th>Revised</th><th>Packs refused, fixed</th><th>Packs refused, revised</th></tr></thead><tbody id="storageRows">'+
       fixed.map((r,i)=>'<tr><td>'+r.label+'</td><td>'+r.originalMissing+' → '+r.missing+'</td><td>'+adaptive[i].originalMissing+' → '+adaptive[i].missing+'</td><td>'+r.rejected+'</td><td>'+adaptive[i].rejected+'</td></tr>').join("")+
       '</tbody></table></div><label>Revised shipment audit <select id="storageScenario" style="max-width:100%">'+adaptive.map((r,i)=>'<option value="'+i+'">'+r.label+'</option>').join("")+'</select></label><div id="spaceAudit"></div>';
     const receiving=receivingComparison(context,report,comparison.fixed.life,result);
     body.insertAdjacentHTML("beforeend",receivingTable(receiving));
     function show(){
       showReceivingAudit(receiving,read("storageScenario").value);
       const r=adaptive[read("storageScenario").value];
       read("spaceAudit").innerHTML='<p>'+r.total+' packs · '+r.used+' used · '+r.expired+' expired · '+r.unused+' usable · '+r.rejected+' refused</p>'+
       r.sites.map(s=>'<details><summary>'+s.site+' · requires '+s.required+' spaces'+(s.requiredHour===null?"":" at hour "+s.requiredHour)+' · '+s.rejected+' refused</summary>'+
       '<div style="overflow:auto"><table><caption>Opening stock and receipts before hourly service</caption><thead><tr><th>Hour</th><th>On hand</th><th>Offered</th><th>Refused</th><th>Stored</th></tr></thead><tbody>'+
       s.receipts.map(t=>'<tr><td>'+t.hour+'</td><td>'+t.before+'</td><td>'+t.offered+'</td><td>'+t.overflow+'</td><td>'+t.level+'</td></tr>').join("")+'</tbody></table></div></details>').join("");
     }
     if(adaptive[old])read("storageScenario").value=old;
     read("storageScenario").onchange=show;show();
     read("fitStorage").onclick=()=>{for(const site of sites)read("space"+site).value=result.minimum[site];update();};
     save.onclick=()=>{
       const record={version:"0.29.0",scope:"Fictional receiving capacity",context,options:report.options,
         percent:report.percent,lag:report.lag,life:comparison.fixed.life,result,receiving};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="storage-replay.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     publishBloodLimits({report,comparison,storage:result});
     mountTransport(context,report,comparison.fixed.life,result,receiving);
     save.disabled=false;
   }catch(error){publishBloodLimits(null);body.textContent=error.message;}
 }
 read("storageControls").oninput=update;update();
}
