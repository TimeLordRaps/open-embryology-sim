"use strict";
function staffingGrid(samples,seed,slots,config,shifts,throughput){
 const prep=typeof module==="undefined"?prepareAccess:require("./access_sweep").prepareAccess;
 const bounds=typeof module==="undefined"?minimumAccess:require("./joint_sites").minimumAccess;
 if(!Number.isInteger(shifts)||shifts<0||shifts>200||
    !Number.isInteger(throughput)||throughput<1||throughput>200)
   throw RangeError("Invalid team shifts or scans per shift");
 const evaluate=prep(samples,seed,slots,config);
 const levels=(center,step,max)=>[...new Set([-2,-1,0,1,2].map(i=>Math.max(0,Math.min(max,center+i*step))))];
 const budgets=levels(config.credits,100,4000),teams=levels(shifts,1,200);
 const minima=[...new Set([Math.max(0,config.minimum-25),config.minimum,Math.min(500,config.minimum+25)])];
 const cache=new Map();
 function point(team,credits,minimum){
   const staffed=Math.min(slots,team*throughput);
   const key=[staffed,credits,minimum].join(",");
   if(!cache.has(key)){
     const access=bounds(staffed,{...config,credits,minimum});
     cache.set(key,{staffed,access,plan:access.feasible?evaluate(staffed,credits,minimum):null});
   }
   return cache.get(key);
 }
 const layers=minima.map(minimum=>({minimum,rows:teams.map(team=>budgets.map(credits=>{
   const current=point(team,credits,minimum);
   const gain=(extraTeam,extraCredits)=>{
     if(!current.plan||credits+extraCredits>4000||team+extraTeam>200)return null;
     return point(team+extraTeam,credits+extraCredits,minimum).plan.scans-current.plan.scans;
   };
   return {team,credits,...current,gains:{shift:gain(1,0),funding:gain(0,100),both:gain(1,100)}};
 }))}));
 return {slots,config,shifts,throughput,teams,budgets,layers};
}
if(typeof module!=="undefined")module.exports={staffingGrid};

function staffControls(){
 return `<h3>Staffing and funding together</h3>
 <p>This separate exercise treats the slot limit as facility capacity. Teams share work across hospitals. One team shift is a fictional block of work with adjustable output. Credits pay for scans only.</p>
 <label class="control">Team shifts <output id="teamCountValue"></output><input id="teamCount" type="range" min="0" max="200" value="8"></label>
 <label class="control">Scans per shift <output id="teamRateValue"></output><input id="teamRate" type="range" min="1" max="200" value="50"></label>
 <label>Minimum per hospital <select id="teamMinimum"></select></label>
 <p>Rows show team shifts. Columns show available credits. Select a cell to inspect completed scans. Dark cells with a dash cannot meet the minimum.</p>
 <div id="teamMap"></div><div id="teamDetail" aria-live="polite"></div>
 <button id="teamExport">Export all staffing comparisons</button>`+localStaffControls();
}
function clearStaff(){
 clearLocalStaff();
 el("teamCount").oninput=el("teamRate").oninput=el("teamMinimum").onchange=el("teamExport").onclick=null;
 for(const id of ["teamMap","teamDetail","teamMinimum"])el(id).replaceChildren();
}
function bindStaff(result,samples){
 clearStaff();
 const count=el("teamCount"),rate=el("teamRate"),level=el("teamMinimum");
 const {slots,config}=result.capacity.hospitals;
 let grid,chosen;
 const inspectLocal=bindLocalStaff(result,samples);
 function inspect(cell){
   chosen=cell;
   inspectLocal(cell,grid.throughput);
   const {plan,team,credits,staffed,access,gains}=cell;
   for(const b of el("teamMap").querySelectorAll("button")){
     const active=b.dataset.cell===team+"-"+credits;
     b.setAttribute("aria-pressed",String(active));
     b.style.boxShadow=active?"inset 0 0 0 2px #ffcf82":"none";
   }
   let html='<h3>'+team+' shifts · '+credits+' credits</h3><p>'+staffed+' staffed slots of '+slots+
     ' facility slots. Largest feasible minimum · '+access.maximum+' per hospital.</p>';
   if(!plan){
     const d=access.shortfall;
     html+='<p class="warn">Minimum unavailable. Additional capacity needed · '+
       [[d.slots,"staffed slots"],[d.credits,"credits"],[d.hospitalOne,"hospital 1 slots"]].filter(([n])=>n).map(([n,s])=>n+" "+s).join(", ")+'.</p>';
   }else{
     const delta=n=>n===null?"Outside grid limits":(n>0?"+":"")+n;
     if(gains.shift===0&&gains.funding===0&&gains.both>0)
       html+='<p class="warn">Only the combined increase adds scans in this comparison.</p>';
     if(plan.scans===slots)
       html+='<p>All facility slots are filled. Extra shifts and credits cannot raise the scan count at this facility limit.</p>';
     html+='<p>'+plan.scans+' scans · '+plan.spent+' credits spent · '+(credits-plan.spent)+' left</p>'+
       '<table><thead><tr><th>Added capacity</th><th>Change in scans</th></tr></thead><tbody>'+
       [["One shift",gains.shift],["100 credits",gains.funding],["Both",gains.both]].map(([s,n])=>'<tr><td>'+s+'</td><td>'+delta(n)+'</td></tr>').join("")+'</tbody></table>'+
       '<p>Week '+result.capacity.targetWeek+' mean absolute error in millimetres. Sizes are head and abdominal circumference and femur length.</p>'+
       '<table><thead><tr><th>Group</th><th>Scans</th><th>Head</th><th>Abdomen</th><th>Femur</th></tr></thead><tbody>'+
       plan.errors.map((row,i)=>'<tr><td>'+(i||"All")+'</td><td>'+(i?plan.counts[i-1]:plan.scans)+'</td>'+row.map(x=>'<td>'+x.toFixed(2)+'</td>').join("")+'</tr>').join("")+'</tbody></table>';
   }
   el("teamDetail").innerHTML=html;
 }
 function show(){
   const layer=grid.layers[level.selectedIndex],map=el("teamMap");
   map.replaceChildren();
   map.style.cssText="display:grid;gap:3px;align-items:center;text-align:center;font-size:13px;grid-template-columns:32px repeat("+grid.budgets.length+",minmax(0,1fr))";
   function label(value){
     const span=document.createElement("span");
     span.textContent=value;
     map.append(span);
   }
   label("↓");
   grid.budgets.forEach(label);
   let target;
   const peak=Math.max(1,...layer.rows.flat().map(c=>c.plan?.scans??0));
   for(const row of layer.rows){
     label(row[0].team);
     for(const cell of row){
       const b=document.createElement("button");
       b.dataset.cell=cell.team+"-"+cell.credits;
       b.textContent=cell.plan?cell.plan.scans:"—";
       b.setAttribute("aria-label",cell.team+" shifts, "+cell.credits+" credits, "+(cell.plan?cell.plan.scans+" scans":"infeasible"));
       b.style.cssText="padding:8px 0;font-size:13px;min-width:0;background:"+(cell.plan?"hsl(164 45% "+(16+21*cell.plan.scans/peak)+"%)":"#0d2023")+";color:white";
       b.onclick=()=>inspect(cell);
       map.append(b);
       if(cell.team===(chosen?.team??grid.shifts)&&cell.credits===(chosen?.credits??config.credits))target=cell;
     }
   }
   inspect(target);
 }
 function rebuild(){
   const minimum=level.value===""?config.minimum:Number(level.value);
   chosen=null;
   el("teamCountValue").value=count.value;
   el("teamRateValue").value=rate.value;
   grid=staffingGrid(samples,result.inputs.seed,slots,config,count.valueAsNumber,rate.valueAsNumber);
   level.replaceChildren(...grid.layers.map(l=>new Option(String(l.minimum),String(l.minimum))));
   level.value=String(minimum);
   show();
 }
 count.oninput=rate.oninput=rebuild;
 level.onchange=show;
 el("teamExport").onclick=()=>{
   const payload={version:result.version,inputs:result.inputs,visitWeek:result.capacity.visitWeek,targetWeek:result.capacity.targetWeek,
     units:"Fictional shifts and credits. Gains in scans for one shift, 100 credits or both. Errors in millimetres for network then hospitals 1 to 4.",
     metrics:result.capacity.results.map(r=>r.metric),grid};
   const a=document.createElement("a");
   a.href=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:"application/json"}));
   a.download="staffing-grid.json";
   a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 };
 rebuild();
}
