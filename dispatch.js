"use strict";
const stagedQueue=typeof module==="undefined"?requestTrials:require("./demand").requestTrials;

// Reclaim a percentage of planned first shipments using largest remainders.
// The dispatch policy receives only site queues visible by the decision hour.
function splitDispatch(ledger,depot,percent,lag,visible){
 const sites=ledger.map(s=>({site:s.site,opening:s.opening,capacity:s.capacity,
   firstArrival:s.arrival,secondArrival:s.arrival+lag,first:s.ship-Math.floor(s.ship*percent/100),
   second:0,visible:visible[s.site].length}));
 let roundUp=Math.round(ledger.reduce((n,s)=>n+s.ship*percent,0)/100)-
   ledger.reduce((n,s)=>n+Math.floor(s.ship*percent/100),0);
 const order=ledger.map((s,i)=>({i,remainder:s.ship*percent%100})).sort((a,b)=>b.remainder-a.remainder);
 for(const {i} of order)if(roundUp>0){sites[i].first--;roundUp--;}
 const reserve=depot-sites.reduce((n,s)=>n+s.first,0);
 let remaining=reserve;
 const deficits=sites.flatMap((s,index)=>visible[s.site].slice(s.opening+s.first)
   .map(hour=>({hour,index}))).sort((a,b)=>a.hour-b.hour||a.index-b.index);
 for(const {index} of deficits){
   if(!remaining)break;
   const s=sites[index];
   if(s.first+s.second>=s.capacity)continue;
   s.second++;remaining--;
 }
 return {sites,reserve,remaining};
}

function stagedStarts(times,limit,s){
 const actual=[];
 const first=s.opening+s.first;
 for(let i=0;i<times.length&&i<first+s.second;i++){
   const available=i<s.opening?0:i<first?s.firstArrival:s.secondArrival;
   actual.push(Math.max(times[i],available,i<limit?0:actual[i-limit]+1));
 }
 return actual;
}
function stagedReplay(context,percent,lag){
 if(!Number.isInteger(percent)||percent<0||percent>100||!Number.isInteger(lag)||lag<1||lag>168)
   throw RangeError("Use a whole percentage from 0 to 100 and a gap from 1 to 168 hours.");
 const {selected,lanes,extra,burstHour,settings,ledger}=context;
 const decision=settings.dispatch+lag;
 const trials=stagedQueue(selected,lanes,extra,burstHour);
 const rows=trials.map(t=>{
   const visible=Object.fromEntries(ledger.map(s=>[s.site,t.requests[s.site].filter(r=>r.eligible<=decision).map(r=>r.eligible)]));
   const plan=splitDispatch(ledger,settings.depot,percent,lag,visible);
   let lost=0,gained=0,longer=0,shorter=0,missing=0,delayed=0,originalMissing=0,originalDelayed=0;
   for(const [i,s] of plan.sites.entries()){
     const times=t.starts[s.site],limit=lanes[s.site];
     const original=stagedStarts(times,limit,{...s,first:ledger[i].ship,second:0});
     const actual=stagedStarts(times,limit,s);
     s.unused=s.opening+s.first+s.second-actual.length;
     s.unfilled=times.length-actual.length;
     missing+=s.unfilled;originalMissing+=times.length-original.length;
     for(let j=0;j<times.length;j++){
       if(original[j]>times[j])originalDelayed++;
       if(actual[j]>times[j])delayed++;
       if(j>=original.length){if(j<actual.length)gained++;}
       else if(j>=actual.length)lost++;
       else if(actual[j]>original[j])longer++;
       else if(actual[j]<original[j])shorter++;
     }
   }
   return {label:t.label,plan,originalMissing,originalDelayed,missing,delayed,lost,gained,longer,shorter};
 });
 return {decision,percent,lag,rows};
}
if(typeof module!=="undefined")module.exports={stagedReplay,splitDispatch,stagedStarts};
