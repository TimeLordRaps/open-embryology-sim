"use strict";
function mountBudget(context){
 const box=read("stockBudget"),body=read("budgetResults"),save=read("saveBudget");
 box.hidden=!context;
 body.replaceChildren();
 save.disabled=true;save.onclick=null;
 read("budgetControls").oninput=null;
 if(!context)return;
 const {trials,lanes,original}=context;
 const current=original.reduce((n,p)=>n+p.opening,0);
 function run(){
   save.disabled=true;save.onclick=null;
   const field=read("openingLimit");
   field.disabled=read("sameBudget").checked;
   if(field.disabled)field.value=current;
   try{
     const report=allocateOpening(trials,lanes,original,field.valueAsNumber,read("keepBaseline").checked,read("guardUnfilled").checked,read("guardSites").checked);
     const {best,baseline,plan,rows}=report;
     const worst=Math.max(...baseline.map(r=>r.missed));
     body.innerHTML=!best?'<p>No split meets the selected limits at this budget with these shipments.</p>':
       '<p id="worstMisses">Worst scenario · <b>'+worst+' misses with '+current+' opening packs</b> in the current plan. Budget plan · <b>'+best.worst+' misses with '+(report.limit-report.unallocated)+' opening packs</b>.</p>'+
       '<p>'+report.unallocated+' opening packs left unassigned. '+report.eligible.toLocaleString('en-US')+' eligible splits examined.</p>'+
       '<table><caption>Packs committed before demand is known</caption><thead><tr><th>Site</th><th>Current opening</th><th>New opening</th><th>Shipment unchanged</th></tr></thead><tbody>'+
       plan.map((p,i)=>'<tr><td>'+p.site+'</td><td>'+original[i].opening+'</td><td>'+p.opening+'</td><td>'+p.ship+'</td></tr>').join("")+
       '</tbody></table><div style="overflow:auto"><table><caption>Blood count starts by scenario</caption><thead><tr><th>Scenario</th><th>Current misses</th><th>Current unfilled</th><th>New misses</th><th>New delayed</th><th>New unfilled</th></tr></thead><tbody>'+
       rows.map((r,i)=>'<tr><td>'+r.label+'</td><td>'+baseline[i].missed+'</td><td>'+baseline[i].unfilled+'</td><td>'+r.missed+'</td><td>'+(r.missed-r.unfilled)+'</td><td>'+r.unfilled+'</td></tr>').join("")+'</tbody></table></div>';
     body.insertAdjacentHTML("beforeend",siteComparison(report));
     const waits=compareWaits(context,report);
     mountWaits(body,waits);
     save.onclick=()=>{
       const record={version:"0.23.0",scope:"Fictional opening stock comparison",...context,report,waits};
       const a=document.createElement("a");
       a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
       a.download="opening-budget.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
     };
     save.disabled=false;
   }catch(error){body.textContent=error.message;}
 }
 read("budgetControls").oninput=run;
 run();
}

function siteComparison(report){
 let increases=0;
 const comparisons=report.siteChecks.map(s=>{
   if(!s.after)return "";
   const rows=s.before.map((before,i)=>{
     const after=s.after[i];
     const worse=after.missed>before.missed||after.unfilled>before.unfilled;
     if(worse)increases++;
     const pair=key=>before[key]+" → "+after[key];
     return '<tr><td>'+before.label+'</td><td>'+before.requests+'</td><td>'+pair("missed")+'</td><td>'+pair("unfilled")+'</td><td>'+
       (worse?'<strong style="color:#ffc289">Increase</strong>':"—")+'</td></tr>';
   }).join("");
   return '<details><summary>'+s.site+' · compare all scenarios</summary><div style="overflow:auto"><table><caption>Current → proposed counts at '+s.site+'</caption><thead><tr><th>Scenario</th><th>Requests</th><th>Missed</th><th>Unfilled</th><th>Warning</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>';
 }).join("");
 return '<div id="siteComparison"><h3>How does each site fare?</h3>'+
 '<p id="siteMinimum">Minimum opening packs to keep both counts from rising anywhere · <b>'+report.siteMinimum+'</b> across the network. '+report.siteChecks.map(s=>s.site+' '+s.minimum).join(' · ')+'.</p>'+
 (report.plan?'<p id="siteWarning">'+increases+' site and scenario pairs with higher misses or unfilled requests. Each pair counts once. Expand a site to see which counts changed.</p>':"")+
 comparisons+'<p>All comparisons use the current shipments and listed scenarios. The site limits can preserve existing shortages. Request comparisons assume identical queue order in both plans.</p></div>';
}
