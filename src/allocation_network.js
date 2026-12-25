"use strict";
// Freeze bookings before evaluation. Guarded routing uses the declared stress set.
function network(plan,settings,quotas=null){
 const {partner=6,partnerDemand=4,partnerSurge=0,travel=1,transferCap=2,
   east=5,eastDemand=3,eastSurge=0,eastTravel=1,extraTravel=1,lossDay=6,loss=3,guarded=false,transferLimit=0}=settings;
 const sites=[{name:"West",capacity:partner,demand:partnerDemand,surge:partnerSurge,travel},
              {name:"East",capacity:east,demand:eastDemand,surge:eastSurge,travel:eastTravel}];
 for(const s of sites)for(const [v,min,max] of [[s.capacity,1,12],[s.demand,0,12],[s.surge,0,24],[s.travel,0,4],
   [transferCap,0,8],[extraTravel,0,4],[lossDay,1,17],[loss,0,12],[transferLimit,0,5]])
   if(!Number.isInteger(v)||v<min||v>max)throw RangeError("Invalid network setting");
 const arrivals=(s,d)=>d<10?s.demand+(d===4?s.surge:0):0;
 // Each site offers only remaining capacity after its own scheduled queue.
 const offers=sites.map(s=>{
   let backlog=0;
   return Array.from({length:plan.days.length+5},(_,day)=>{
     backlog+=arrivals(s,day);
     const own=Math.min(backlog,s.capacity);
     backlog-=own;
     return {day,open:s.capacity-own};
   });
 });
 if(typeof guarded!=="boolean")throw TypeError("Invalid routing mode");
 // Project each partner's FIFO transfer service with and without a loss.
 // Later departures cannot jump ahead because travel is constant per site.
 const projections=guarded?sites.map(s=>[0,loss].map(reduction=>{
   let backlog=0;
   const spare=[];
   return {
     first(arrival){
       for(let day=arrival;;day++){
         while(spare.length<=day){
           const d=spare.length;
           const slots=Math.max(0,s.capacity-(d===lossDay-1?reduction:0));
           backlog+=arrivals(s,d);
           spare.push(Math.max(0,slots-backlog));
           backlog=Math.max(0,backlog-slots);
         }
         if(spare[day]>0)return day;
       }
     },
     commit(day){spare[day]--;}
   };
 })):null;
 const jobs=plan.jobs.map(({id,arrival})=>({id,arrival}));
 const waiting=[],bookings=[];
 let cursor=0;
 for(const d of plan.days){
   while(cursor<jobs.length&&jobs[cursor].arrival===d.day)waiting.push(jobs[cursor++]);
   for(const job of waiting.splice(0,d.available-d.served))job.done=d.day;
   if(!plan.ledger.some(e=>e.day===d.day))continue;
   const remaining=quotas?.[d.day]?.slice()??[transferCap,transferCap];
   let local=d.day,free=0,sent=0;
   for(let i=0;i<waiting.length&&sent<transferCap;){
     const options=sites.map((s,k)=>({k,slot:offers[k][d.day+s.travel]}))
       .filter(x=>remaining[x.k]>0&&x.slot.open>0).sort((a,b)=>a.slot.day-b.slot.day||b.slot.open-a.slot.open||a.k-b.k);
     if(!options.length)break;
     while(!free){
       local++;
       free=dispatchSlots(local,d.day,plan.days[local].available,plan.ledger,settings);
     }
     let chosen=options[0];
     if(guarded){
       for(const option of options){
         option.days=projections[option.k].map(p=>p.first(option.slot.day+extraTravel));
         option.worst=Math.max(option.slot.day,...option.days);
       }
       chosen=options.filter(o=>o.slot.day<local&&o.worst<=local+transferLimit)
         .sort((a,b)=>a.worst-b.worst||a.slot.day-b.slot.day)[0];
     }
     if(!chosen||local<=chosen.slot.day){free--;i++;continue;}
     const {k,slot}=chosen;
     if(guarded)projections[k].forEach((p,j)=>p.commit(chosen.days[j]));
     const [job]=waiting.splice(i,1);
     bookings.push({id:job.id,departure:d.day,site:k,expected:slot.day,earliestLocal:local,...(guarded?{projectedWorst:chosen.worst}:{})});
     remaining[k]--;
     slot.open--;
     sent++;
   }
 }
 if(waiting.length||cursor!==jobs.length)throw Error("Incomplete local service");
 function replay(delay,lossSite){
   const completed=jobs.map(j=>({...j}));
   const calendars=sites.map((s,k)=>{
     const incoming=bookings.filter(b=>b.site===k).map(b=>({...b,arrival:b.expected+delay}));
     const days=[],pending=[];
     let backlog=0,next=0;
     for(let day=0;day<10||backlog||pending.length||next<incoming.length;day++){
       const slots=Math.max(0,s.capacity-(day===lossDay-1&&lossSite===k?loss:0));
       backlog+=arrivals(s,day);
       const own=Math.min(backlog,slots);
       backlog-=own;
       while(next<incoming.length&&incoming[next].arrival===day)pending.push(incoming[next++]);
       const served=pending.splice(0,slots-own);
       for(const item of served)Object.assign(completed[item.id],{transfer:item,done:day});
       days.push({day,slots,own,backlog,served:served.length,waiting:pending.length});
     }
     return days;
   });
   const differences=completed.map(j=>plan.jobs[j.id].done-j.done);
   return {delay,lossSite,calendars,completed,saved:differences.reduce((x,y)=>x+y,0),
     earlier:differences.filter(x=>x>0).length,later:differences.filter(x=>x<0).length,
     worstDelay:Math.max(0,...differences.map(x=>-x))};
 }
 return {sites,bookings,scenarios:[replay(0,-1),replay(extraTravel,-1),replay(extraTravel,0),replay(extraTravel,1)]};
}
function routeScore(route){
   const s=route.scenarios;
   return [Math.min(...s.map(r=>r.saved)),-Math.max(...s.map(r=>r.later)),
     -Math.max(...s.map(r=>r.worstDelay)),s[0].saved,-route.bookings.length];
 };
function compareRoutes(a,b){
   for(let i=0;i<a.score.length;i++)if(a.score[i]!==b.score[i])return b.score[i]-a.score[i];
   return 0;
 };
// Offline search on the frozen local schedule. Quotas restrict the same
// guarded dispatcher. Equivalent prefixes leave identical partner queues.
function optimizeNetwork(plan,settings){
 const opts={...settings,guarded:true};
 const initial=network(plan,opts);
 const cap=settings.transferCap??2;
 const dates=plan.ledger.map(e=>e.day);
 let best={route:initial,score:routeScore(initial),quotas:{}};
 let frontier=[best],evaluated=1,pruned=false;
 const choices=[];
 for(let total=cap;total>=0;total--)for(let west=0;west<=total;west++)choices.push([west,total-west]);
 for(const [index,day] of dates.entries()){
   const next=new Map();
   for(const prefix of frontier)for(const pair of choices){
     const quotas={...prefix.quotas,[day]:pair};
     const route=network(plan,opts,quotas);
     evaluated++;
     const candidate={quotas,score:routeScore(route),route};
     if(compareRoutes(candidate,best)<0)best=candidate;
     if(index===dates.length-1)continue;
     const key=route.bookings.filter(b=>b.departure<=day).map(b=>[b.id,b.departure,b.site].join("/")).join(",");
     if(!next.has(key))next.set(key,candidate);
   }
   frontier=[...next.values()].sort(compareRoutes);
   if(frontier.length>16){pruned=true;frontier.length=16;}
 }
 return {...best.route,search:{evaluated,pruned,quotas:best.quotas,score:best.score}};
}
// Closure backup capacity remains announced. Ordinary shift losses are
// revealed on the shift itself and never applied retrospectively to a quote.
function dispatchSlots(day,today,actual,ledger,settings){
 if(settings.sameDayStaff&&day>today&&day<10&&day%2===1&&!ledger.some(e=>e.day===day)){
   if(!Number.isInteger(settings.capacity)||settings.capacity<1||settings.capacity>12)
     throw RangeError("Missing nominal shift capacity");
   return settings.capacity;
 }
 return actual;
}
// Dispatch receives only local counts through today, committed quotas,
// announced service capacity and the published partner calendars.
function decideToday(history,availability,closure,committed,settings){
 const today=history.length-1;
 const days=[],jobs=[],ledger=closure.filter(day=>day<=today).map(day=>({day}));
 let head=0;
 for(let day=0;day<=today||head<jobs.length;day++){
   if(day>=1000)throw RangeError("Calendar exceeds 1000 days");
   const {arrivals,served}=history[day]??{arrivals:0,served:0};
   const available=availability(day);
   if(![available,served,arrivals].every(x=>Number.isInteger(x)&&x>=0)||served>available)
     throw RangeError("Invalid visible calendar");
   days.push({day,available,served});
   for(let n=0;n<arrivals;n++)jobs.push({id:jobs.length,arrival:day});
   for(let n=served;n<available&&head<jobs.length;n++)jobs[head++].done=day;
 }
 const plan={days,jobs,ledger},cap=settings.transferCap??2;
 if(!Number.isInteger(cap)||cap<0||cap>8)throw RangeError("Invalid transfer cap");
 const opts={...settings,guarded:true};
 let best=null;
 for(let total=0;total<=cap;total++)for(let west=0;west<=total;west++){
   const pair=[west,total-west];
   const route=network(plan,{...opts,sameDayStaff:false},{...committed,[today]:pair});
   const candidate={pair,score:routeScore(route),bookings:route.bookings.filter(b=>b.departure===today)};
   if(!best||compareRoutes(candidate,best)<0)best=candidate;
 }
 return {day:today,arrived:jobs.length,...best};
}
function onlineNetwork(plan,settings){
 const history=[],decisions=[],quotas={};
 const closure=plan.ledger.map(e=>e.day);
 const opts={...settings,guarded:true};
 for(const d of plan.days){
   history.push({arrivals:d.arrivals,served:d.served});
   if(!closure.includes(d.day))continue;
   const visible=i=>dispatchSlots(i,d.day,plan.days[i]?.available,plan.ledger,opts);
   const decision=decideToday(history,visible,closure,quotas,opts);
   quotas[d.day]=decision.pair;
   decisions.push(decision);
 }
 // The full local schedule enters only after the final quota has been fixed.
 const route=network(plan,opts,quotas);
 if(JSON.stringify(route.bookings)!==JSON.stringify(decisions.flatMap(d=>d.bookings)))
   throw Error("A committed transfer changed in replay");
 return {...route,decisions};
}
module.exports={network,optimizeNetwork,routeScore,compareRoutes,dispatchSlots,decideToday,onlineNetwork};
