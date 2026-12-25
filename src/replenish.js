"use strict";
const rollingEngine=typeof module==="undefined"?{stagedReplay,requestTrials}:
 {stagedReplay:require("./dispatch").stagedReplay,requestTrials:require("./demand").requestTrials};

// Continue an existing two-trip commitment. Each site keeps all outstanding
// reservations, including stock on the road. No later trip can overtake one.
function replenish(context,percent,lag,options){
 const {rounds,interval,delivery,deliveryRound}=options;
 const valid=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 if(!valid(rounds,1,24)||!valid(interval,1,168)||!valid(delivery,0,1000)||!valid(deliveryRound,1,24))
   throw RangeError("Enter whole review counts and replenishment settings within the shown limits.");
 const initial=rollingEngine.stagedReplay(context,percent,lag);
 const {selected,lanes,extra,burstHour,settings}=context;
 const trials=rollingEngine.requestTrials(selected,lanes,extra,burstHour);
 function run(t,base,packs){
   let depot=base.plan.remaining;
   const sites=base.plan.sites.map(s=>({
     site:s.site,capacity:s.capacity,travel:s.firstArrival-settings.dispatch,
     shipped:s.first+s.second,
     ready:[...Array(s.opening).fill(0),...Array(s.first).fill(s.firstArrival),...Array(s.second).fill(s.secondArrival)]
   }));
   const history=[];
   for(let round=1;round<=rounds;round++){
     const hour=initial.decision+round*interval;
     const received=round===deliveryRound?packs:0;
     depot+=received;
     const needs=[];
     const records=sites.map((s,i)=>{
       const visible=t.requests[s.site].filter(j=>j.eligible<=hour);
       for(const job of visible.slice(s.ready.length))needs.push({i,eligible:job.eligible});
       return {site:s.site,visible:visible.length,committed:s.ready.length,
         inTransit:s.ready.filter(h=>h>hour).length,need:Math.max(0,visible.length-s.ready.length),
         room:s.capacity-s.shipped,sent:0,arrival:null};
     });
     needs.sort((a,b)=>a.eligible-b.eligible||a.i-b.i);
     for(const {i} of needs){
       if(!depot)break;
       const s=sites[i],r=records[i];
       if(s.shipped>=s.capacity)continue;
       r.sent++;s.shipped++;depot--;
       r.arrival=hour+s.travel;
       s.ready.push(r.arrival);
     }
     history.push({round,hour,received,depot,records});
   }
   let missing=0,delayed=0,unused=0;
   const outcomes=sites.map(s=>{
     const times=t.starts[s.site],limit=lanes[s.site],starts=[];
     for(let i=0;i<Math.min(times.length,s.ready.length);i++){
       const start=Math.max(times[i],s.ready[i],i<limit?0:starts[i-limit]+1);
       starts.push(start);
       if(start>times[i])delayed++;
     }
     missing+=times.length-starts.length;
     unused+=s.ready.length-starts.length;
     return {site:s.site,starts,unfilled:times.length-starts.length,unused:s.ready.length-starts.length};
   });
   return {history,outcomes,missing,delayed,unused,depot};
 }
 const rows=trials.map((t,i)=>{
   const base=initial.rows[i];
   const existing=run(t,base,0);
   const resupplied=delivery?run(t,base,delivery):existing;
   return {label:t.label,initialMissing:base.missing,initialDelayed:base.delayed,existing,resupplied};
 });
 return {percent,lag,options,secondHour:initial.decision,rows};
}
if(typeof module!=="undefined")module.exports={replenish};
