"use strict";
function localStaffStudy(samples,seed,slots,config,shifts,throughput,sharing,roadSettings=undefined,closed=undefined){
 const prep=typeof module==="undefined"?prepareAccess:require("./access_sweep").prepareAccess;
 const access=typeof module==="undefined"?minimumAccess:require("./joint_sites").minimumAccess;
 if(!Array.isArray(shifts)||shifts.length!==4||!shifts.every(x=>Number.isInteger(x)&&x>=0)||
    shifts.reduce((a,b)=>a+b,0)>200||!Number.isInteger(throughput)||throughput<1||throughput>200||
    !Number.isInteger(sharing)||sharing<0||sharing>2000)throw RangeError("Invalid shift or sharing settings");
 const evaluate=prep(samples,seed,slots,config);
 const capacity=shifts.map(n=>n*throughput);
 const total=capacity.reduce((a,b)=>a+b,0);
 const staffed=Math.min(total,slots);
 const bounds=access(staffed,config);
 const needs=n=>capacity.map(x=>Math.max(0,n-x));
 const needed=n=>needs(n).reduce((a,b)=>a+b,0);
 const required=needed(config.minimum);
 function scenario(cap){
   let maximum=bounds.maximum;
   while(needed(maximum)>cap)maximum--;
   const gap=Math.max(0,required-cap);
   if(config.minimum>maximum)return {cap,maximum,gap,plan:null};
   const plan=evaluate(staffed,config.credits,config.minimum,{capacity,sharing:cap});
   // A case can consume either local capacity or a single unit of unused remote capacity.
   const spare=capacity.map((x,i)=>Math.max(0,x-plan.counts[i]));
   const transfers=[];
   plan.counts.forEach((n,to)=>{
     let need=n-capacity[to];
     for(let from=0;from<4&&need>0;from++){
       const units=Math.min(spare[from],need);
       if(units>0)transfers.push({from:from+1,to:to+1,units});
       spare[from]-=units;
       need-=units;
     }
     if(need>0)throw Error("Unfunded work capacity");
   });
   const shared=transfers.reduce((s,t)=>s+t.units,0);
   if(shared>cap||spare.reduce((a,b)=>a+b,0)+plan.scans!==total)throw Error("Capacity conservation failed");
   return {cap,maximum,gap,plan,shared,transfers,spare};
 }
 const road=roadSettings===undefined?{}:{road:(typeof module==="undefined"?corridorStudy:require("./staff_routes").corridorStudy)(
   evaluate,staffed,config,capacity,sharing,bounds,roadSettings)};
 const network=closed===undefined?{}:{network:(typeof module==="undefined"?networkStudy:require("./staff_network").networkStudy)(
   evaluate,staffed,config,capacity,sharing,bounds,roadSettings,closed)};
 return {...road,...network,slots,config,shifts:[...shifts],throughput,capacity,total,staffed,bounds,deficits:needs(config.minimum),
   required,local:scenario(0),limited:scenario(sharing),pooled:scenario(2000)};
}
if(typeof module!=="undefined")module.exports={localStaffStudy};

function localStaffControls(){
 const options=[1,2,3,4].map(i=>'<option>'+i+'</option>').join("");
 return `<h3>Local staffing and shared capacity</h3>
 <p id="localContext"></p>
 <p>Move whole shifts between hospitals, keeping the total fixed. The default split repeats 1, 1, 2 and 4 shifts per eight. Changing the shift total or rerunning hospital settings resets the split. Each shared unit covers one scan using spare capacity elsewhere. This fictional exercise assumes no travel time or extra cost.</p>
 <label>From <select id="localFrom">${options}</select></label>
 <label>To <select id="localTo">${options}</select></label>
 <button id="localMove">Move one shift</button>
 <label class="control">Maximum shared units <output id="localValue"></output><input id="localShare" type="range" min="0" max="2000" step="1" value="50"></label>
 <div id="localResults" aria-live="polite"></div>
 ${corridorControls()}
 ${networkControls()}
 ${trafficControls()}
 ${visitControls()}
 <button id="localExport">Export local comparison</button>`;
}
function clearLocalStaff(){
 corridorInputs(null);
 roadClosures(null);
 clearTraffic();
 clearVisits();
 el("networkResult").replaceChildren();
 el("networkDiagram").replaceChildren();
 el("roadResults").replaceChildren();
 el("localFrom").onchange=el("localTo").onchange=el("localMove").onclick=el("localShare").oninput=el("localExport").onclick=null;
 el("localContext").textContent="";
 el("localResults").replaceChildren();
}
function bindLocalStaff(result,samples){
 const {slots,config}=result.capacity.hospitals;
 const from=el("localFrom"),to=el("localTo"),share=el("localShare");
 from.value="4";to.value="2";
 let shifts,cell,rate,study;
 function validate(){
   el("localMove").disabled=from.value===to.value||!shifts[from.selectedIndex];
 }
 function draw(){
   validate();
   const params={...config,credits:cell.credits,minimum:cell.access.requested};
   study=localStaffStudy(samples,result.inputs.seed,slots,params,shifts,rate,share.valueAsNumber,corridorInputs(draw),roadClosures(draw));
   const {local,limited,pooled}=study;
   el("localContext").textContent="Selected cell · "+cell.team+" shifts at "+rate+" scans each · "+cell.credits+" credits · minimum "+params.minimum+" scans per hospital.";
   el("localValue").value=share.value;
   const cases=[["Local",local],["Limited",limited],["Pooled",pooled]];
   const table=(headers,rows)=>'<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+
     rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
   renderCorridor(study,table);
   renderNetwork(study,table);
   bindTraffic(study,samples,table,()=>bindVisits(study,result.inputs,samples,table));
   const status=!study.bounds.feasible?"The selected cell cannot meet the minimum even with full sharing. Check its shortfalls above.":
     limited.gap?"Limited sharing needs "+limited.gap+" more "+(limited.gap===1?"unit":"units")+" to meet the minimum.":
     "Limited sharing meets the minimum. "+limited.shared+" units used.";
   const unused=limited.plan?"Unused work capacity · "+limited.spare.reduce((a,b)=>a+b,0)+" scans. "+limited.plan.spent+" credits spent.":"";
   const ledger=limited.plan?limited.transfers.map(t=>"Hospital "+t.from+" → "+t.to+" · "+t.units+" units").join("<br>"):"";
   el("localResults").innerHTML=table(["Site","Shifts","Capacity","Shortfall"],shifts.map((s,i)=>[i+1,s,study.capacity[i],study.deficits[i]]))+
     '<p>Shortfalls below the minimum before sharing · '+study.required+' scans.<br>'+status+'</p>'+
     table(["Sharing","Scans","Shared","Max"],cases.map(([name,c])=>[name,c.plan?.scans??"—",c.shared??"—",c.maximum]))+
     '<p>Max is the largest feasible minimum per hospital. A dash means the requested minimum is infeasible.</p>'+
     (unused?'<p>'+unused+'</p>':'')+(ledger?'<p>'+ledger+'</p>':'')+
     table(["Site","Local","Limited","Pooled"],shifts.map((s,i)=>[i+1,...cases.map(([,c])=>c.plan?.counts[i]??"—")]))+
     '<p>Scans by hospital above. Week '+result.capacity.targetWeek+' network mean absolute error in millimetres below.</p>'+
     table(["Sharing","Head","Abdomen","Femur"],cases.map(([name,c])=>[name,...(c.plan?c.plan.errors[0].map(x=>x.toFixed(3)):["—","—","—"])]));
 }
 from.onchange=to.onchange=validate;
 share.oninput=draw;
 el("localMove").onclick=()=>{if(from.value===to.value||!shifts[from.selectedIndex])return;shifts[from.selectedIndex]--;shifts[to.selectedIndex]++;draw();};
 el("localExport").onclick=()=>{
   const payload={version:result.version,inputs:result.inputs,visitWeek:result.capacity.visitWeek,targetWeek:result.capacity.targetWeek,
     units:"One shared unit covers one fictional scan. Errors in millimetres, network then hospitals 1 through 4.",
     metrics:result.capacity.results.map(r=>r.metric),study};
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
   a.download="local-staff.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 return (next,throughput)=>{
   if(!cell||cell.team!==next.team){
     shifts=[0,0,0,0];
     for(let i=0;i<next.team;i++)shifts[[3,2,1,0,3,2,3,3][i%8]]++;
   }
   cell=next;rate=throughput;draw();
 };
}
