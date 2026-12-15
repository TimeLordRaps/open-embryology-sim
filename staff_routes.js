"use strict";
const hospitalKm=[0,10,30,60];

// Sites lie on one corridor. All use the same maximum distance and deadline.
// For recipients in geographic order, consume the leftmost reachable spare capacity.
// Exchanging crossing assignments preserves both distance bounds on this line.
function corridorLedger(capacity,counts,settings){
 const {radius,deadline,delay,fee}=settings;
 const spare=capacity.map((n,i)=>Math.max(0,n-counts[i]));
 const unmet=[0,0,0,0],transfers=[];
 let shared=0;
 for(let to=0;to<4;to++){
   let need=counts[to]-capacity[to];
   for(let from=0;from<4&&need>0;from++){
     const distance=Math.abs(hospitalKm[from]-hospitalKm[to]);
     const minutes=delay+distance;
     if(!spare[from]||distance>radius||minutes>deadline)continue;
     const units=Math.min(need,spare[from]);
     transfers.push({from:from+1,to:to+1,units,distance,minutes,credits:units*fee});
     shared+=units;
     spare[from]-=units;
     need-=units;
   }
   unmet[to]=Math.max(0,need);
 }
 return {spare,unmet,transfers,shared,transferCost:shared*fee};
}

function corridorStudy(evaluate,staffed,config,capacity,sharing,bounds,settings,routeOverride=null){
 const valid=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
 if(!settings||!valid(settings.radius,60)||!valid(settings.deadline,120)||
    !valid(settings.delay,60)||!valid(settings.fee,10))throw RangeError("Invalid corridor controls");
 const route=routeOverride??(counts=>corridorLedger(capacity,counts,settings));
 const feasible=n=>{
   const r=route(Array(4).fill(n));
   return !r.unmet.some(Boolean)&&r.shared<=sharing&&n*(config.cost+3)+r.transferCost<=config.credits;
 };
 let maximum=0,high=bounds.maximum;
 while(maximum<high){
   const mid=Math.ceil((maximum+high)/2);
   if(feasible(mid))maximum=mid;else high=mid-1;
 }
 const floor=config.minimum;
 const requested=route(Array(4).fill(floor));
 const required=requested.shared+requested.unmet.reduce((a,b)=>a+b,0);
 const result={settings:{...settings},...(routeOverride?{}:{positionsKm:[...hospitalKm]}),maximum,
   shortfall:{...bounds.shortfall,unreachable:requested.unmet,sharing:Math.max(0,required-sharing),
     credits:Math.max(0,bounds.requiredCredits+required*settings.fee-config.credits)},plan:null};
 if(floor>maximum)return result;
 const selected=routeOverride?[]:null;
 const plan=evaluate(staffed,config.credits,floor,{capacity,sharing,route,selected,fee:settings.fee});
 const ledger=route(plan.counts);
 if(ledger.unmet.some(Boolean)||ledger.shared>sharing||
    plan.spent!==plan.scans+(config.cost-1)*plan.counts[0]+ledger.transferCost||
    plan.spent>config.credits||ledger.spare.reduce((a,b)=>a+b,0)+plan.scans!==capacity.reduce((a,b)=>a+b,0))
   throw Error("Invalid corridor allocation");
 return {...result,plan,...ledger,...(selected?{selected}:{})};
}
if(typeof module!=="undefined")module.exports={corridorLedger,corridorStudy};

const corridorFields=[
 ["radius","Maximum direct distance in kilometres",60,60],
 ["deadline","Time available in minutes",120,60],
 ["delay","Preparation time in minutes",60,10],
 ["fee","Extra credits per shared scan",10,1]
];
function corridorControls(){
 return '<h3>Travel limits and sharing costs</h3>'+
   '<p>Four fictional hospitals sit at 0, 10, 30 and 60 kilometres along one road. Spare work capacity can travel directly at one kilometre per minute after preparation. All departures start preparation together. Arrival at the deadline counts.</p>'+
   corridorFields.map(([key,label,max,value])=>'<label class="control">'+label+'<output id="roadValue'+key+'"></output><input type="range" id="road'+key+'" min="0" max="'+max+'" value="'+value+'"></label>').join("")+
   '<p>The same sharing cap applies. Fees consume the shared credit budget. The original priority order stays fixed. The local export includes these results.</p><div id="roadResults" aria-live="polite"></div>';
}
function corridorInputs(handler){
 const settings={};
 for(const [key] of corridorFields){
   const input=el("road"+key);
   input.oninput=handler;
   settings[key]=input.valueAsNumber;
   el("roadValue"+key).value=input.value;
 }
 return settings;
}
function renderCorridor(study,table){
 const {limited,road}=study;
 const {settings,shortfall,plan}=road;
 const reach=Math.min(settings.radius,Math.max(0,settings.deadline-settings.delay));
 let html='<p>Effective reach · '+reach+' kilometres<br>Largest feasible minimum · '+road.maximum+' scans per hospital</p>';
 if(!plan){
   const missing=shortfall.unreachable.reduce((s,n)=>s+n,0);
   html+='<p class="warn">Minimum unavailable. Shortfalls can overlap.</p>'+
     [[shortfall.slots,"staffed slots"],[shortfall.hospitalOne,"hospital 1 slots"],[shortfall.credits,"credits including fees"],
      [shortfall.sharing,"shared units"],[missing,"units without a reachable donor"]].filter(([n])=>n).map(([n,s])=>'<div>'+n+' '+s+'</div>').join("");
 }else{
   html+=table(["Sharing","Scans","Spent","Shared"],[["Instant",limited.plan.scans,limited.plan.spent,limited.shared],["Road",plan.scans,plan.spent,road.shared]])+
     '<p>Road spending · '+(plan.spent-road.transferCost)+' scan credits and '+road.transferCost+' transfer credits. '+(study.config.credits-plan.spent)+' credits left.</p>'+
     table(["Site","Instant","Road","Spare"],plan.counts.map((n,i)=>[i+1,limited.plan.counts[i],n,road.spare[i]]))+
     '<p>Scan counts by hospital and unused road capacity above. Network mean absolute error in millimetres below.</p>'+
     table(["Sharing","Head","Abdomen","Femur"],[["Instant",...limited.plan.errors[0].map(x=>x.toFixed(3))],["Road",...plan.errors[0].map(x=>x.toFixed(3))]])+
     (road.transfers.length?table(["Route","Units","Minutes","Credits"],road.transfers.map(t=>[t.from+" → "+t.to,t.units,t.minutes,t.credits])):"<p>No transfers used.</p>");
 }
 el("roadResults").innerHTML=html;
}
