"use strict";
// Reuse the complete priority orders. Ranking never reads the error columns.
function prepareAccess(samples,seed,slots,config){
 const orders=typeof module==="undefined"?hospitalOrders:require("./joint_sites").hospitalOrders;
 const scores=samples.map(s=>s.score);
 orders(scores,seed,slots,config);
 const {cost,limit,minimum}=config;
 if(!Number.isInteger(minimum))throw RangeError("Missing minimum");
 const full=orders(scores,seed,2000,{credits:4000,cost,limit:500});
 const priority=full.perCredit.selected.map(id=>id-1);
 const reserve=full.rounds.selected.map(id=>id-1);
 const rank=new Uint16Array(2000);
 reserve.forEach((id,k)=>rank[id]=k);
 const base=new Float64Array(12),delta=new Float64Array(6000);
 samples.forEach(({present,absent},i)=>{
   for(let m=0;m<3;m++){
     if(!Number.isFinite(present[m])||!Number.isFinite(absent[m]))throw RangeError("Missing path error");
     base[3*(i%4)+m]+=absent[m];
     delta[3*i+m]=present[m]-absent[m];
   }
 });
 // Callers pass only feasible reservations, with the original cost and site limit.
 return function evaluate(slots,budget,floor,local=null){
   const totals=base.slice(),counts=[0,0,0,0];
   let spent=0,scans=0,borrowed=0;
   if(local){
     const {capacity,sharing}=local;
     if(!Array.isArray(capacity)||capacity.length!==4||!capacity.every(x=>Number.isInteger(x)&&x>=0)||
        !Number.isInteger(sharing)||sharing<0||slots>capacity.reduce((s,x)=>s+x,0)||
        capacity.reduce((s,x)=>s+Math.max(0,floor-x),0)>sharing)
       throw RangeError("Invalid local capacity or infeasible sharing");
   }
   function add(i){
     const site=i%4;
     if(local&&counts[site]>=local.capacity[site]){
       borrowed++;
       spent+=local.fee??0;
     }
     if(local?.selected)local.selected.push(i+1);
     counts[site]++;
     spent+=site===0?cost:1;
     scans++;
     for(let m=0;m<3;m++)totals[3*site+m]+=delta[3*i+m];
   }
   for(let k=0;k<floor*4;k++)add(reserve[k]);
   for(const i of priority){
     if(scans===slots||spent===budget)break;
     if(rank[i]<floor*4)continue;
     if(local&&counts[i%4]>=local.capacity[i%4]&&borrowed>=local.sharing)continue;
     if(i%4===0&&(counts[0]===limit||spent+cost>budget))continue;
     if(local?.route){
       const trial=counts.slice();
       trial[i%4]++;
       const extra=counts[i%4]>=local.capacity[i%4]?local.fee:0;
       if(spent+(i%4===0?cost:1)+extra>budget||local.route(trial).unmet.some(Boolean))continue;
     }
     add(i);
   }
   const errors=[[0,0,0]];
   for(let k=0;k<4;k++){
     const local=[0,1,2].map(m=>totals[3*k+m]/500);
     local.forEach((x,m)=>errors[0][m]+=x/4);
     errors.push(local);
   }
   return {minimum:floor,credits:budget,scans,spent,counts,errors};
 };
}
function accessSweep(samples,seed,slots,config,axis){
 if(!["minimum","credits"].includes(axis))throw RangeError("Invalid sweep axis");
 const evaluate=prepareAccess(samples,seed,slots,config);
 const {credits,cost,limit,minimum}=config;
 const rows=[];
 const first=axis==="credits"?minimum*(cost+3):0;
 const last=axis==="credits"?(minimum>limit||4*minimum>slots?-1:4000):
   Math.min(limit,Math.floor(slots/4),Math.floor(credits/(cost+3)));
 for(let value=first;value<=last;value++){
   const floor=axis==="minimum"?value:minimum;
   const budget=axis==="credits"?value:credits;
   rows.push(evaluate(slots,budget,floor));
 }
 return rows;
}
if(typeof module!=="undefined")module.exports={accessSweep,prepareAccess};

function sweepControls(){
 return `<h3>Access and forecast tradeoffs</h3>
 <p>Replay every feasible whole value on one axis. Other constraints stay fixed. The chart compares the network with hospital 1 under the minimum allocation.</p>
 <label style="display:block">Vary <select style="max-width:100%" id="sweepAxis"><option value="minimum">Minimum per hospital</option><option value="credits">Network credits</option></select></label>
 <label style="display:block">Size <select style="max-width:100%" id="sweepMetric"><option>Head circumference</option><option>Abdominal circumference</option><option>Femur length</option></select></label>
 <button id="sweepRun">Map feasible settings</button>
 <p id="sweepStatus" role="status"></p>
 <div id="sweepPanel" hidden>
 <label class="control" style="display:block">Inspect setting <output style="display:block" id="sweepValue"></output><input style="box-sizing:border-box;width:calc(100% - 8px)" id="sweepIndex" type="range" min="0" step="1"></label>
 <div id="sweepChart"></div>
 <button id="sweepApply">Apply inspected setting</button>
 <button id="sweepSave">Export sweep</button></div>`;
}
function clearSweep(){
 el("sweepPanel").hidden=true;
 el("sweepChart").replaceChildren();
 el("sweepStatus").textContent="";
 for(const id of ["sweepRun","sweepApply","sweepSave"])el(id).onclick=null;
 el("sweepIndex").oninput=el("sweepAxis").onchange=el("sweepMetric").onchange=null;
}
function bindSweep(result,samples,reprice){
 clearSweep();
 const axis=el("sweepAxis"),metric=el("sweepMetric"),picker=el("sweepIndex");
 const {config,slots}=result.capacity.hospitals;
 const {seed}=result.inputs;
 function run(){
   const key=axis.value;
   const rows=accessSweep(samples,seed,slots,config,key);
   el("sweepPanel").hidden=!rows.length;
   if(!rows.length){
     el("sweepStatus").textContent="No budget can meet this minimum with the current slot and hospital limits.";
     el("sweepChart").replaceChildren();
     return;
   }
   const label=key==="credits"?"credits":"scans per hospital";
   const end=rows.length-1;
   el("sweepStatus").textContent=rows.length+" settings · "+rows[0][key]+" to "+rows[end][key]+" "+label+
     ". Forecast errors at week "+result.capacity.targetWeek+" in millimetres.";
   // Find the final plateau by scanning backward. An earlier flat segment can end.
   let plateau=end;
   const final=rows[end];
   while(plateau>0){
     const prior=rows[plateau-1];
     if(prior.spent!==final.spent||prior.counts.some((n,i)=>n!==final.counts[i])||
        prior.errors.some((group,i)=>group.some((v,j)=>Math.abs(v-final.errors[i][j])>1e-10)))break;
     plateau--;
   }
   if(plateau<end)el("sweepStatus").textContent+=" From "+rows[plateau][key]+" "+label+
     " onward, scan counts, spending and forecast errors stay unchanged.";
   picker.max=end;
   picker.disabled=end===0;
   picker.value=Math.min(end,Math.max(0,config[key]-rows[0][key]));
   function plot(){
     const m=metric.selectedIndex;
     const ys=rows.flatMap(r=>[r.errors[0][m],r.errors[1][m]]);
     const top=Math.max(...ys),bottom=Math.min(...ys);
     const x=i=>end===0?245:70+350*i/end;
     const y=v=>top===bottom?103:18+170*(top-v)/(top-bottom);
     const lines=["#93e4c2","#ffc289"].map((color,k)=>
       '<polyline stroke="'+color+'" stroke-width="2.5" fill="none" points="'+rows.map((r,i)=>x(i).toFixed(2)+","+y(r.errors[k][m]).toFixed(2)).join(" ")+'"/>').join("");
     const tick=(a,b,t)=>'<text x="'+a+'" y="'+b+'">'+t+'</text>';
     const labels=tick(0,y(top)+5,top.toFixed(2))+(bottom===top?"":tick(0,193,bottom.toFixed(2)))+
       tick(x(0)-6,216,rows[0][key])+(end?tick(392,216,rows[end][key]):"");
     function inspect(){
       const i=picker.valueAsNumber,r=rows[i];
       el("sweepValue").value=r[key]+" "+label;
       el("sweepChart").innerHTML='<p>Green · network &nbsp; Gold · hospital 1<br>Mean absolute error in millimetres</p>'+
         '<svg viewBox="0 0 460 228" role="img" aria-label="Mean absolute error by '+label+'" fill="#eff6ee" font-size="17">'+
         (plateau<end?'<rect x="'+x(plateau)+'" y="10" width="'+(x(end)-x(plateau))+'" height="186" fill="#ffffff" opacity=".07"/>':'')+labels+lines+
         '<path d="M'+x(i)+' 10v186" stroke="#bed0cf" stroke-dasharray="4 4"/>'+
         [0,1].map(k=>'<circle cx="'+x(i)+'" cy="'+y(r.errors[k][m])+'" r="5" fill="'+(k?"#ffc289":"#93e4c2")+'"/>').join("")+'</svg>'+
         '<p>'+r.scans+' scans · '+r.spent+' of '+r.credits+' credits spent<br>Minimum · '+r.minimum+' per hospital</p>'+
         '<table><thead><tr><th>Group</th><th>Scans</th><th>Error</th></tr></thead><tbody>'+
         r.errors.map((v,k)=>'<tr><td>'+(k?"Hospital "+k:"Network")+'</td><td>'+(k?r.counts[k-1]:r.scans)+'</td><td>'+v[m].toFixed(3)+'</td></tr>').join("")+'</tbody></table>';
     }
     picker.oninput=inspect;
     inspect();
   }
   metric.onchange=plot;
   plot();
   el("sweepApply").onclick=()=>{
     el("siteInput"+key).value=rows[picker.valueAsNumber][key];
     reprice();
   };
   el("sweepSave").onclick=()=>{
     const report={version:result.version,inputs:result.inputs,axis:key,visitWeek:result.capacity.visitWeek,
       targetWeek:result.capacity.targetWeek,metrics:result.capacity.results.map(r=>r.metric),
       units:"Mean absolute errors in millimetres. Network first, then hospitals 1 through 4. Fictional credits.",rows};
     const a=document.createElement("a");
     a.href=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:"application/json"}));
     a.download="access-"+key+".json";
     a.click();
     setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   };
 }
 el("sweepRun").onclick=run;
 axis.onchange=()=>bindSweep(result,samples,reprice);
}
