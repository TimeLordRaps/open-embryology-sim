"use strict";
const read=id=>document.getElementById(id);
const serviceList=access("Harbor",24).map(s=>s.name);
const labels={separate:"Separate plans",arrival:"Arrival order",deadline:"Deadline order",speed:"Earliest finish",balance:"Balanced starts",refined:"After refinement",exhaustive:"Exhaustive comparison"};
function generate(){
 const fixed=read("controls").hidden;
 const n=id=>read(id).valueAsNumber;
 if(!fixed)for(const field of read("controls").querySelectorAll("input")){
   if(!Number.isInteger(field.valueAsNumber)||!field.validity.valid)throw Error("Enter whole numbers within the control limits.");
 }
 const names=Object.keys(links);
 const cases=fixed?[["Valley",1,12,40],["Valley",0,8,30],["Harbor",1,12,30]].map(([origin,arrival,deadline,budget])=>({origin,arrival,deadline,budget,required:serviceList})):
   Array.from({length:n("count")},(_,i)=>({
    origin:read("origin").value==="Rotate sites"?names[i%names.length]:read("origin").value,
    arrival:Math.floor(i*n("span")/n("count")),deadline:n("deadline"),budget:n("budget"),required:serviceList
   }));
 return {cases,protect:read("protect").checked,lanes:Object.fromEntries(names.map(site=>[site,fixed?1:n("lanes")])),outage:fixed?null:read("outage").value||null,delay:fixed?0:n("delay")};
}
function bottlenecks(schedule){
 const groups=new Map();
 for(const c of schedule.encounters)for(const task of c.items){
   const name=task.site+" · "+task.name;
   if(!groups.has(name))groups.set(name,{name,jobs:0,waiting:0,worst:0});
   const g=groups.get(name);
   g.jobs++;g.waiting+=task.wait;g.worst=Math.max(g.worst,task.wait);
 }
 return Array.from(groups.values()).sort((a,b)=>b.waiting-a.waiting);
}
function refinementSummary(search){
 const {prior,changes,accepted,tested,pairsAccepted,pairsTested}=search;
 const missed=changes.filter(c=>c.before<=c.due&&c.after>c.due);
 const recovered=changes.filter(c=>c.before>c.due&&c.after<=c.due);
 const list=changes.slice().sort((a,b)=>Number(b.after>b.due&&b.before<=b.due)-Number(a.after>a.due&&a.before<=a.due));
 return `<section><h2>What changed?</h2>
 <p>Starting schedule · ${labels[prior.mode]}. Tested ${tested} assignments and accepted ${accepted} revisions. Paired changes · ${pairsAccepted} accepted from ${pairsTested} tested.</p>
 <p id="crossings" class="${missed.length?"warn":""}">Newly late · ${missed.length} &nbsp; Back on time · ${recovered.length}</p>
 ${list.length?`<details><summary>Inspect ${list.length} affected encounters</summary>
 <table><caption>Finish times in hours from exercise start. Cost change in fictional units.</caption>
 <thead><tr><th>Case</th><th>Due</th><th>Before</th><th>After</th><th>Cost change</th><th>Reassignment</th></tr></thead>
 <tbody>${list.map(c=>'<tr><td>'+c.caseNumber+'</td><td>'+c.due+'</td><td>'+c.before+'</td><td class="'+(c.after>c.due?'warn':'')+'">'+c.after+'</td><td>'+c.costChange+'</td><td>'+(c.routes.map(r=>r.service+' · '+r.from+' → '+r.to).join('<br>')||'Queue effect')+'</td></tr>').join("")}</tbody></table></details>`:""}</section>`;
}
function originSummary(rows){
 const rate=(count,total)=>(100*count/total).toFixed(1)+"%";
 const shares=rows.map(r=>r.onTime/r.total);
 const gap=rows.length<2?"One referring site represented.":"On-time gap between highest and lowest sites · "+
   (100*(Math.max(...shares)-Math.min(...shares))).toFixed(1)+" percentage points.";
 return '<section id="originAccess"><h2>Access by referring site</h2>'+
   '<p>On-time shares include every request from each site, including unassigned requests. '+gap+
   ' These fictional sites may differ in budget, deadlines and arrival times.</p>'+
   '<div style="overflow-x:auto"><table><thead><tr><th>Origin</th><th>Requests</th><th>Separate plans on time</th>'+
   '<th>Selected on time</th><th>Selected late</th><th>Unassigned</th></tr></thead><tbody>'+
   rows.map(r=>'<tr><th scope="row">'+r.origin+'</th><td>'+r.total+'</td><td>'+r.baselineOnTime+' ('+rate(r.baselineOnTime,r.total)+
     ')</td><td>'+r.onTime+' ('+rate(r.onTime,r.total)+')</td><td>'+r.late+'</td><td>'+r.unassigned+'</td></tr>').join("")+
   '</tbody></table></div></section>';
}
function pairedDelayTable(pair){
 const rows=[],orders=[];
 for(const [label,items] of Object.entries(pair.lateHours)){
   for(const site of pair[label]){
     const late=items.filter(item=>item.origin===site.origin);
     const sum=key=>late.reduce((total,item)=>total+item[key],0);
     const sensitive=late.filter(r=>r.queue!==r.referralFirst.queue);
     const reverse=key=>late.reduce((s,r)=>s+r.referralFirst[key],0);
     const changed=sensitive.length?`<details><summary>${sensitive.length}</summary>Requests ${sensitive.map(r=>r.request).join(", ")}</details>`:"0";
     orders.push(`<tr><th scope="row">${site.origin} · ${label}</th><td>${reverse("queue")}</td>
       <td>${reverse("referral")}</td><td>${changed}</td></tr>`);
     rows.push(`<tr><th scope="row">${site.origin} · ${label}</th><td>${late.length}</td><td>${sum("total")}</td>
       <td>${sum("queue")}</td><td>${sum("referral")}</td><td>${sum("reporting")}</td></tr>`);
   }
 }
 return `<div id="pairedDelays"><h3>Hours past deadline</h3>
   <p>Only late assigned requests contribute hours. Unassigned requests have no completion time.
   Holding routes fixed, remove queue waits first, then referral time. Each column shows the hours removed.
   Reporting shows the lateness left over.</p>
   <div style="overflow-x:auto"><table><thead><tr><th>Origin and schedule</th><th>Late requests</th><th>Total hours</th>
   <th>Queue</th><th>Referral</th><th>Reporting</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></div>
   <div id="pairedOrder"><h3>What changes if referral time is removed first?</h3>
   <p>Keep each wait duration fixed while removing referral time, then remove waits.
   Total late hours and reporting hours stay the same. Expand a nonzero count to see which requests
   split hours differently between queues and referrals. This calculation does not reschedule services.</p>
   <div style="overflow-x:auto"><table><thead><tr><th>Origin and schedule</th><th>Queue hours</th>
   <th>Referral hours</th><th>Requests with a different split</th></tr></thead><tbody>${orders.join("")}</tbody></table></div></div>`;
}
function delayReplayTable(pair){
 const rows=pair.delayReplay;
 if(!rows)return "<p>Match the current outage and hourly capacity to isolate referral delay.</p>";
 if(!rows.length)return "<p>No assigned requests available for delay replay.</p>";
 const methods=[["current","Current"],["fixedWait","Original waits and routes"],
   ["requeued","Rebuilt queues on original routes"],["replanned","Rebuilt queues and reselected routes"],
   ["protectedFinish","Protect original-route deadlines during route search"]];
 const body=methods.map(([key,label])=>{
   const m=pair.delayMetrics[key];
   return `<tr><th scope="row">${label}</th><td>${m.late}</td><td>${m.lateHours}</td>
     <td>${m.worstHours}</td><td>${m.cost}</td><td>${m.elapsedHours}</td></tr>`;
 }).join("");
 const changed=rows.filter(r=>r.fixedWait!==r.requeued);
 const crossings=list=>list.length?`<details><summary>${list.length}</summary>${list.map(r=>
   "Request "+r.request+(r.rerouted?" · route changed":" · same route")).join("<br>")}</details>`:"0";
 const impact=pair.routeImpact.map(r=>`<tr><th scope="row">${r.origin}</th><td>${r.total}</td>
   <td>${r.unassigned}</td><td>${r.originalHours}</td><td>${r.replannedHours}</td>
   <td>${crossings(r.newlyLate)}</td><td>${crossings(r.newlyOnTime)}</td></tr>`).join("");
 return `<div id="delayReplay"><h3>Referral delay replay</h3>
   <p>Across ${rows.length} assigned requests, rebuilding queues changed ${changed.length} completion times
   compared with holding waits fixed. The last four rows use ${pair.delay} extra referral hours.
   Original waits are an arithmetic comparison and may violate capacity.</p>
   <p>The final row starts from rebuilt queues on original routes and preserves every deadline met there.
   The search prioritizes worst delay, then cost and elapsed time. It may miss better schedules.
   Costs include service charges and one fee per referred request. Elapsed hours sum the time from arrival
   to the last report for each assigned request.</p>
   <div style="overflow-x:auto"><table><thead><tr><th>Timing assumption</th><th>Late requests</th><th>Total late hours</th>
   <th>Worst delay (hours)</th><th>Cost (fictional units)</th><th>Total elapsed hours</th></tr></thead>
   <tbody>${body}</tbody></table></div></div>
   <div id="routeImpact"><h3>Who gained or lost an on-time result?</h3>
   <p>Both schedules use the alternative delay and rebuilt queues. Compare original routes with reselected routes.
   Expand counts for request numbers. A request can keep its route and still change outcome when other requests move.</p>
   <div style="overflow-x:auto"><table><thead><tr><th>Referring site</th><th>Requests</th><th>Unassigned</th>
   <th>Late hours on original routes</th><th>Late hours after replanning</th><th>Newly late</th><th>Newly on time</th></tr></thead>
   <tbody>${impact}</tbody></table></div></div>
   <div id="guardedImpact"><h3>Protecting original-route deadlines</h3>
   <p>Compared with rebuilt queues on original routes, no previously on-time requests became late.
   Recovered requests were late on those routes and met their deadlines under protection.</p>
   <div style="overflow-x:auto"><table><thead><tr><th>Origin</th><th>Original late hours</th>
   <th>Protected late hours</th><th>Recovered requests</th></tr></thead><tbody>
   ${pair.routeImpact.map(r=>`<tr><th scope="row">${r.origin}</th><td>${r.originalHours}</td><td>${r.protectedHours}</td>
   <td>${r.recovered.length?`<details><summary>${r.recovered.length}</summary>${r.recovered.join(", ")}</details>`:"0"}</td></tr>`).join("")}
   </tbody></table></div></div>`;
}
function mountPairedSurge(input,update){
 const panel=document.createElement("section");
 panel.innerHTML=`<h2>Replay the same requests</h2>
   <p>Change network availability, hourly capacity or extra referral hours. Both schedules are recalculated using the same fictional arrivals, deadlines and budgets. An unassigned request has no affordable complete route.</p>
   <div class="controls"><label>Alternative outage<select id="pairedOutage"><option value="">None</option><option>Harbor</option><option>Valley</option><option>Ridge</option></select></label>
   <label>Alternative starts per service per hour at each site<select id="pairedStarts"><option>1</option><option>2</option><option>3</option><option>4</option></select></label>
   <label>Alternative extra referral hours<input id="pairedDelay" type="number" min="0" max="168" step="1"></label></div>
   <button id="pairedRun">Compare schedules</button><div id="pairedResult" aria-live="polite"></div>`;
 read("originAccess").after(panel);
 const outage=read("pairedOutage"),starts=read("pairedStarts"),result=read("pairedResult");
 const delay=read("pairedDelay");
 delay.value=input.delay;
 outage.value=input.outage||"";
 const n=Object.values(input.lanes)[0];
 starts.value=String(n===4?3:n+1);
 function reset(){update(null);result.replaceChildren()}
 panel.oninput=reset;
 read("pairedRun").onclick=()=>{
   reset();
   try{
     const pair=pairedSurge(input,access,outage.value||null,Number(starts.value),delay.valueAsNumber);
     const changed=pair.transitions.reduce((sum,t)=>sum+(t.before===t.after?0:t.requests.length),0);
     result.innerHTML=`<p>${changed} of ${input.cases.length} requests changed outcome. Expand a count for request numbers.</p>
       <div style="overflow-x:auto"><table><thead><tr><th>Origin</th><th>Current</th><th>Alternative</th><th>Requests</th></tr></thead><tbody>`+
       pair.transitions.map(t=>`<tr><th scope="row">${t.origin}</th><td>${t.before}</td><td>${t.after}</td>
       <td><details><summary>${t.requests.length}</summary>${t.requests.join(", ")}</details></td></tr>`).join("")+"</tbody></table></div>";
     result.insertAdjacentHTML("beforeend",delayReplayTable(pair)+pairedDelayTable(pair));
     update(pair);
   }catch(error){result.textContent=error.message}
 };
}
function display(out,byOrigin){
 const {selected,unavailable,exact,comparisons}=out;
 const excluded=unavailable.length?'<section class="warn" id="excluded">'+unavailable.length+' unassigned. No complete assignment within budget and availability. These cases are excluded from all queue statistics.<details><summary>Case numbers</summary>'+unavailable.join(", ")+'</details></section>':"";
 if(!selected)return excluded+originSummary(byOrigin);
 const card=(label,value)=>'<article><small>'+label+'</small><br><strong>'+value+'</strong></article>';
 const rows=exact?[...comparisons,exact]:comparisons;
 const waits=bottlenecks(selected);
 const floor=Math.max(...out.bounds.map(b=>b.minLate));
 const hours=Math.max(...out.bounds.map(b=>b.minWorstDelay));
 const reference=exact?'Unconstrained exhaustive search '+(compareSchedule(selected,exact)===0?"matches the selected objective.":"finds a better objective. Compare late counts as well as cost."):"Optimality unknown. No exhaustive search for this exercise.";
 return excluded+'<div class="cards">'+card("ON TIME",selected.encounters.length-selected.late)+card("LATE",selected.late)+card("UNASSIGNED",unavailable.length)+card("WORST DELAY · HOURS",selected.maxLate)+'</div>'+
 originSummary(byOrigin)+`<section><h2>Schedule comparison</h2><p id="comparisonNote">Selected heuristic · ${labels[selected.mode]}. ${reference}</p>
 <table><caption>Delay and elapsed time in hours · fictional cost units</caption>
 <thead><tr><th>Method</th><th>Late</th><th>Worst delay</th><th>Cost</th><th>Summed elapsed</th></tr></thead><tbody id="methods">${rows.map(s=>'<tr'+(s.mode===selected.mode?' style="color:#9debc8"':'')+'><td>'+labels[s.mode]+'</td><td>'+s.late+'</td><td>'+s.maxLate+'</td><td>'+s.cost+'</td><td>'+s.totalElapsed+'</td></tr>').join("")}</tbody></table></section>
 ${refinementSummary(out.search)}
 <section><h2>Capacity limits</h2><p id="floor">At least ${floor} assigned encounters must be late. Worst delay cannot be below ${hours} hours.</p><table><thead><tr><th>Service</th><th>Required</th><th>Optimistic slots</th><th>Minimum late</th></tr></thead><tbody>${out.bounds.map(b=>"<tr><td>"+b.name+"</td><td>"+b.count+"</td><td>"+b.optimisticSlots+"</td><td>"+b.minLate+"</td></tr>").join("")}</tbody></table><p>These lower bounds pool eligible sites, remove referral delays and allow every request from the earliest arrival to the latest deadline. Use the largest shortage across services. Adding them would count some cases twice. Zero does not guarantee a feasible schedule.</p></section>
 <section><h2>Where the queues build</h2><p>Waiting starts after referral and ends at service start. Bars show total waiting hours for the selected heuristic.</p>
 <table><thead><tr><th>Site and service</th><th>Jobs</th><th>Total wait</th><th>Longest wait</th></tr></thead><tbody id="waits">${waits.map(w=>'<tr><td>'+w.name+'</td><td>'+w.jobs+'</td><td>'+w.waiting+'<div class="bar"><div style="width:'+100*w.waiting/Math.max(1,waits[0].waiting)+'%"></div></div></td><td>'+w.worst+'</td></tr>').join("")}</tbody></table></section>`;
}
function refresh(){
 const output=read("output"),save=read("save");
 save.disabled=true;save.onclick=null;output.replaceChildren();mountSupply(null,null);mountProjection(null,null);
 try{
   const input=generate(),out=surgePlan(input,access);
   const byOrigin=surgeAccessByOrigin(input,out);
   output.innerHTML=display(out,byOrigin);mountSupply(input,out,(settings,result)=>mountProjection(input,out,settings,result));
   let comparison=null;
   mountPairedSurge(input,pair=>{comparison=pair});
   save.onclick=()=>{
     const catalog=Object.fromEntries(Object.keys(links).map(site=>[site,access(site,168).map(({name,cost,hours})=>({name,cost,hours}))]));
     const record={scope:"Fictional surge exercise",version:"0.10.0",input,catalog,links,out,byOrigin,...(comparison?{comparison}:{})};
     const a=document.createElement("a");
     a.href=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:"application/json"}));
     a.download="diagnostic-surge.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   };
   save.disabled=false;
 }catch(error){output.textContent=error.message;}
}
function preset(size){
 read("controls").hidden=!size;read("controls").style.display=size?"grid":"none";
 read("fixed").hidden=!!size;
 if(size)for(const [key,value] of Object.entries({count:size,span:size===100?20:24,origin:"Harbor",deadline:24,budget:40,outage:"",lanes:1,delay:0}))read(key).value=value;
 refresh();
}
read("controls").oninput=refresh;
read("protect").onchange=refresh;
read("wave").onclick=()=>preset(100);
read("large").onclick=()=>preset(1000);
read("example").onclick=()=>preset(0);
preset(100);





