"use strict";
// Each road admits one batch every five minutes in both directions combined.
// Process arrivals by time, then transfer order. Reserve the earliest free entry.
function queueTransfers(network,controls,adaptive=false){
 const {capacity,background,road}=controls;
 const {current,roads,closed}=network;
 if(!Number.isInteger(capacity)||capacity<1||capacity>2000||
    !Number.isInteger(background)||background<0||background>2000)
   throw RangeError("Invalid road throughput or competing load");
 const key=(a,b)=>a<b?a+"-"+b:b+"-"+a;
 if(roads.some(([, ,minutes])=>!Number.isSafeInteger(minutes)||minutes<=0||minutes%5))
   throw RangeError("Road times must be positive five-minute multiples");
 const edges=new Map(roads.map(([a,b,minutes])=>[key(a,b),{minutes,next:0,entries:[]}]));
 if(!(road===null&&background===0&&closed.length===roads.length)&&(!edges.has(road)||closed.includes(road)))throw RangeError("Choose an open road for competing traffic");
 if(!current.plan)return null;
 const {delay,deadline}=current.settings;
 const events=new Map(),actual=new Map();
 // Estimate all remaining simple paths against reservations already made.
 // Only the next road is booked. Reconsider at the next junction.
 function choose(path,target,time,distance){
   let best;
   function visit(nodes,ready,total){
     const here=nodes.at(-1);
     if(here===target){
       if(!best||ready<best.ready||(ready===best.ready&&total<best.total))
         best={ready,total,next:nodes[path.length]};
       return;
     }
     for(const [a,b,length] of roads){
       if(a!==here&&b!==here)continue;
       const next=a===here?b:a,id=key(a,b);
       if(nodes.includes(next)||closed.includes(id)||total+length>current.settings.radius)continue;
       const enter=Math.max(ready,delay+5*Math.floor(edges.get(id).next/capacity));
       visit([...nodes,next],enter+length,total+length);
     }
   }
   visit(path,time,distance);
   if(!best)throw Error("No admissible continuation");
   return best.next;
 }
 const summaries=current.transfers.map(({via,units})=>({via,units,onTime:0,late:0,first:Infinity,last:0}));
 function schedule(time,item){
   if(!events.has(time))events.set(time,[]);
   events.get(time).push(item);
 }
 function admit(edge,time,units,index,advance){
   edge.next=Math.max(edge.next,(time-delay)/5*capacity);
   while(units){
     const enter=delay+5*Math.floor(edge.next/capacity);
     const batch=Math.min(units,capacity-edge.next%capacity);
     edge.entries.push({enter,ready:time,units:batch,transfer:index});
     edge.next+=batch;
     units-=batch;
     if(advance)advance(enter+edge.minutes,batch);
   }
 }
 if(background)admit(edges.get(road),delay,background,null,null);
 summaries.forEach((t,index)=>schedule(delay,{index,leg:0,units:t.units,path:[t.via[0]],distance:0}));
 // All edges have positive durations that are multiples of five minutes.
 for(let time=delay;events.size;time+=5){
   const arrivals=events.get(time);
   if(!arrivals)continue;
   events.delete(time);
   arrivals.sort((a,b)=>a.index-b.index);
   for(const {index,leg,units,path,distance} of arrivals){
     let t=summaries[index];
     if(adaptive){
       const here=path.at(-1),target=t.via.at(-1);
       if(here!==target){
         for(let i=0;i<units;i++){
           const dest=choose(path,target,time,distance);
           const edge=edges.get(key(here,dest));
           admit(edge,time,1,index,next=>schedule(next,{index,path:[...path,dest],
             distance:distance+edge.minutes,units:1}));
         }
         continue;
       }
       const name=index+":"+path.join("-");
       if(!actual.has(name))actual.set(name,{transfer:index,via:path,units:0,onTime:0,late:0,
         first:Infinity,last:0,changed:path.join("-")!==t.via.join("-")});
       t=actual.get(name);
       t.units+=units;
     }
     if(adaptive||leg===t.via.length-1){
       t[time<=deadline?"onTime":"late"]+=units;
       t.first=Math.min(t.first,time);
       t.last=Math.max(t.last,time);
       continue;
     }
     const id=key(t.via[leg],t.via[leg+1]),edge=edges.get(id);
     if(!edge||closed.includes(id)||edge.minutes<=0||edge.minutes%5)throw Error("Invalid scheduled route");
     admit(edge,time,units,index,(next,n)=>schedule(next,{index,leg:leg+1,units:n}));
   }
 }
 const ledger=Object.fromEntries([...edges].map(([id,e])=>[id,e.entries]));
 if(!adaptive)return {summaries,ledger};
 const routes=[...actual.values()];
 return {summaries:routes,ledger,rerouted:routes.reduce((n,t)=>n+(t.changed?t.units:0),0)};
}

function trafficStudy(network,samples,controls,adaptive=false){
 const {current}=network;
 const replay=queueTransfers(network,controls,adaptive);
 if(!replay)return null;
 const {plan,selected}=current;
 const counts=[...plan.counts];
 for(const t of replay.summaries)counts[t.via.at(-1)-1]-=t.late;
 const remaining=[...counts];
 const completed=selected.filter(id=>{
   const site=(id-1)%4;
   if(!remaining[site])return false;
   remaining[site]--;
   return true;
 });
 if(remaining.some(Boolean)||new Set(completed).size!==completed.length)throw Error("Invalid completed roster");
 const delivered=new Set(completed);
 const errors=Array.from({length:5},()=>[0,0,0]);
 samples.forEach((s,i)=>{
   const row=delivered.has(i+1)?s.present:s.absent;
   row.forEach((x,m)=>{
     errors[0][m]+=x/2000;
     errors[1+i%4][m]+=x/500;
   });
 });
 return {controls:{...controls},...replay,counts,completed,errors,spent:plan.spent,
   missed:plan.scans-completed.length,shortfall:counts.map(n=>Math.max(0,plan.minimum-n))};
}
if(typeof module!=="undefined")module.exports={queueTransfers,trafficStudy};

function trafficControls(){
 return `<h3>Shared road capacity</h3>
 <p>Replay the selected routes with queues. Each road admits a batch every five minutes, starting after preparation. Both directions use the same capacity. Competing requests enter the selected road first.</p>
 <label class="control">Units per road every five minutes <output id="trafficRateValue"></output><input type="range" id="trafficRate" min="1" max="2000" value="25"></label>
 <label>Competing traffic on <select id="trafficRoad"></select></label>
 <label class="control">Competing units <output id="trafficLoadValue"></output><input type="range" id="trafficLoad" min="0" max="2000" value="0"></label>
 <p>Plans and spending stay fixed. Late units cannot support a scan at this visit. Each hospital keeps its earliest selections in allocation order. The local export includes the queue replay.</p>
 <div id="trafficResults" aria-live="polite"></div>`;
}
function clearTraffic(){
 el("trafficRate").oninput=el("trafficLoad").oninput=el("trafficRoad").onchange=null;
 el("trafficResults").replaceChildren();
 el("trafficRoad").replaceChildren();
}
function bindTraffic(study,samples,table,refreshVisits){
 const {network}=study,{current,closed,roads}=network;
 const rate=el("trafficRate"),load=el("trafficLoad"),road=el("trafficRoad"),out=el("trafficResults");
 const prior=road.value;
 const available=roads.map(([a,b])=>a+"-"+b).filter(id=>!closed.includes(id));
 road.replaceChildren(...available.map(id=>new Option(id,id)));
 if(available.includes(prior))road.value=prior;
 road.disabled=load.disabled=!available.length;
 function draw(){
   el("trafficRateValue").value=rate.value;
   el("trafficLoadValue").value=load.disabled?"Off":load.value;
   const {plan}=current;
   if(!plan){
     study.traffic=study.adaptiveTraffic=null;
     refreshVisits();
     out.textContent="No feasible plan to replay at the requested minimum.";
     return;
   }
   const replay=study.traffic=trafficStudy(network,samples,{capacity:rate.valueAsNumber,
     road:road.value||null,background:load.disabled?0:load.valueAsNumber});
   const adaptive=study.adaptiveTraffic=trafficStudy(network,samples,replay.controls,true);
   refreshVisits();
   out.innerHTML='<h3>'+replay.completed.length+' of '+plan.scans+' scans completed</h3>'+
     '<p>'+replay.missed+' late · '+replay.spent+' credits committed. Deadline · '+current.settings.deadline+' minutes.</p>'+
     table(["Site","Planned","On time","Shortfall"],replay.counts.map((n,i)=>[i+1,plan.counts[i],n,replay.shortfall[i]]))+
     '<p>Shortfall is relative to the requested minimum per hospital.</p>'+
     (replay.summaries.length?table(["Path","On time","Late","Arrival"],replay.summaries.map(t=>[t.via.join(" → "),t.onTime,t.late,t.first+"–"+t.last]))+
       '<p>Arrival shows the first and last unit in minutes from the start of preparation.</p>':'<p>No transfers needed.</p>')+
     '<h3>Adaptive routes · '+adaptive.completed.length+' of '+plan.scans+' scans completed</h3>'+
     '<p>'+adaptive.rerouted+' units changed route · '+adaptive.missed+' late. Each unit takes the first leg of the fastest projected route within the distance limit. It checks queues again at each junction. Future arrivals are unknown. This can also worsen results.</p>'+
     table(["Site","Fixed gap","Adaptive gap"],adaptive.shortfall.map((n,i)=>[i+1,replay.shortfall[i],n]))+
     (adaptive.summaries.length?table(["Path","On time","Late","Arrival"],adaptive.summaries.map(t=>[t.via.join(" → "),t.onTime,t.late,t.first+"–"+t.last])):'')+
     '<p>Network mean absolute error in millimetres</p>'+
     table(["Case","Head","Abdomen","Femur"],[["Planned",...plan.errors[0].map(x=>x.toFixed(3))],["Fixed",...replay.errors[0].map(x=>x.toFixed(3))],["Adaptive",...adaptive.errors[0].map(x=>x.toFixed(3))]]);
 }
 rate.oninput=load.oninput=road.onchange=draw;
 draw();
}
