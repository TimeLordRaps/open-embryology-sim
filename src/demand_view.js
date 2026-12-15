"use strict";
function mountDemand(input,out,settings,result){
 const box=read("demand"),content=read("demandResults"),button=read("saveDemand");
 button.disabled=true;button.onclick=null;
 mountBudget();mountDispatch();
 box.hidden=!result;
 content.replaceChildren();
 read("demandControls").oninput=null;
 if(!result)return;
 function update(){
   mountBudget();mountDispatch();
   button.disabled=true;button.onclick=null;
   try{
     const extra=read("extraRequests").valueAsNumber,burstHour=read("burstHour").valueAsNumber;
     const trials=demandTrials(out.selected,input.lanes,extra,burstHour);
     const data=fixedSupplyComparison(trials,result.ledger,settings.depot,input.lanes);
     const total=data.original.reduce((n,p)=>n+p.opening,0);
     content.innerHTML='<p id="demandTotal">Minimum total opening packs across these scenarios · <b>'+data.openingTotal+'</b> with '+(settings.depot-data.depotRemaining)+' packs shipped. Current opening stock · '+total+'.</p>'+
     '<div style="overflow:auto"><table><caption>One fixed split for every scenario, in packs</caption><thead><tr><th>Site</th><th>Peak demand</th><th>Before delivery at most</th><th>Open with</th><th>Ship</th></tr></thead><tbody>'+
     data.proposed.map(s=>'<tr><td>'+s.site+'</td><td>'+s.peak+'</td><td>'+s.early+'</td><td>'+s.opening+'</td><td>'+s.ship+'</td></tr>').join("")+
     '</tbody></table></div><div style="overflow:auto"><table><caption>Blood count starts affected by inventory and resulting queues</caption><thead><tr><th>Scenario</th><th>Requests</th><th>Current delayed</th><th>Current unfilled</th><th>Fixed split misses</th><th>Fixed split unused packs</th></tr></thead><tbody id="demandRows">'+
     data.current.map((r,i)=>'<tr><td>'+r.label+'</td><td>'+r.requests+'</td><td>'+(r.missed-r.unfilled)+'</td><td>'+r.unfilled+'</td><td>'+data.protected[i].missed+'</td><td>'+data.protected[i].unused+'</td></tr>').join("")+'</tbody></table></div>';
     const risk=burstRisk(trials,data,input.lanes,read("burstChance").valueAsNumber,read("burstShared").valueAsNumber);
     const percent=x=>(100*x).toFixed(2)+"%";
     content.insertAdjacentHTML("beforeend",'<h3>What if several sites surge together?</h3>'+
       '<p>Each active site has the same assumed chance of receiving the extra requests. A shared draw makes all active sites surge together or none. Otherwise sites draw independently. These fictional probabilities apply only here. A miss is a delayed or unfilled start.</p>'+
       '<div style="overflow:auto"><table><caption>Network misses with frozen shipments</caption><thead><tr><th>Arrivals</th><th>Stock</th><th>Draw</th><th>Mean misses</th><th>Any miss</th><th>95th percentile of misses</th></tr></thead><tbody id="burstRows">'+
       risk.rows.map(r=>'<tr><td>'+r.arrivals+'</td><td>'+r.stock+'</td><td>'+r.draw+'</td><td>'+r.mean.toFixed(2)+'</td><td>'+percent(r.any)+'</td><td>'+r.p95+'</td></tr>').join("")+'</tbody></table></div>');
     mountDispatch({selected:out.selected,lanes:input.lanes,extra,burstHour,settings,ledger:result.ledger,excluded:out.unavailable});
     mountBudget({trials,lanes:input.lanes,original:data.original,extra,burstHour,selected:out.selected,settings,excluded:out.unavailable});
     button.onclick=()=>{
       const record={version:"0.20.0",scope:"Fictional fixed shipment comparison",settings,extra,burstHour,lanes:input.lanes,selected:out.selected,excluded:out.unavailable,trials,data,risk};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="fixed-shipments.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     button.disabled=false;
   }catch(error){content.textContent=error.message;}
 }
 read("demandControls").oninput=update;
 update();
}
