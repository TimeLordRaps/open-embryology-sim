"use strict";
const expiryEngine=typeof module==="undefined"?{stagedReplay,requestTrials}:
 {stagedReplay:require("./dispatch").stagedReplay,requestTrials:require("./demand").requestTrials};

// The manifest is frozen before replay. Preserve the planned queue order and
// consume the earliest-expiring available lot at the actual service start.
function useLots(times,limit,lots,until=Infinity){
 const starts=[],sources=[];
 const sorted=[...lots].sort((a,b)=>a.expires-b.expires||a.arrival-b.arrival);
 for(const time of times){
   const i=starts.length;
   let hour=Math.max(time,i>=limit?starts[i-limit]+1:0);
   let next=Infinity;
   for(const lot of sorted)if(lot.left&&lot.expires>hour&&lot.arrival<lot.expires)
     next=Math.min(next,lot.arrival);
   if(!Number.isFinite(next))break;
   hour=Math.max(hour,next);
   if(hour>=until)break;
   const lot=sorted.find(l=>l.left&&l.arrival<=hour&&hour<l.expires);
   lot.left--;starts.push(hour);sources.push(lot.source);
 }
 return {starts,sources};
}
// Receiving precedes service at the same hour. Only replay the known prefix.
function projectedSpace(site,times,lanes,arrival,capacity){
 const copies=site.lots.map(l=>({...l}));
 useLots(times,lanes,copies,arrival);
 const held=copies.reduce((n,l)=>n+(l.arrival<=arrival&&l.expires>arrival?l.left:0),0);
 if(!Number.isInteger(capacity)||capacity<held||capacity>3000)throw RangeError("Invalid receiving capacity.");
 return capacity-held;
}
function expirationReplay(context,report,life,policy="fixed",caps=null){
 if(caps&&policy!=="adaptive")throw Error("Capacity planning requires adaptive dispatch.");
 if(!["fixed","compareFixed","adaptive"].includes(policy))throw Error("Unknown shipment policy");
 for(const key of ["local","depot","fresh"])
   if(!Number.isInteger(life[key])||life[key]<1||life[key]>10000)
     throw RangeError("Use whole lifetimes of 1 to 10,000 hours.");
 const {selected,lanes,extra,burstHour,settings}=context;
 const trials=expiryEngine.requestTrials(selected,lanes,extra,burstHour);
 const staged=expiryEngine.stagedReplay(context,report.percent,report.lag);
 // Align audits, including across changes in lifetime. Removing usable
 // stock from the fixed manifest can only remove or delay starts. An upper
 // bound after the final planned arrival allows every remaining queue to drain.
 let auditHour=0;
 for(const [i,t] of trials.entries()){
   const base=report.rows[i].resupplied;
   auditHour=Math.max(auditHour,base.history.at(-1).hour);
   for(const s of staged.rows[i].plan.sites){
     const jobs=t.starts[s.site];
     const last=Math.max(s.first?s.firstArrival:0,s.second?s.secondArrival:0,
       ...base.history.map(h=>h.records.find(r=>r.site===s.site).arrival??0));
     const possible=policy==="fixed"?0:base.history.at(-1).hour+s.firstArrival-settings.dispatch;
     const start=Math.max(last,possible,jobs.at(-1)??0);
     auditHour=Math.max(auditHour,start+Math.max(0,Math.ceil(jobs.length/lanes[s.site])-1));
   }
 }
 const rows=trials.map((trial,i)=>{
   const base=report.rows[i].resupplied,initial=staged.rows[i].plan.sites;
   const stock=[{source:"depot",left:settings.depot,expires:life.depot}];
   const horizon=auditHour;
   const sites=initial.map(s=>({site:s.site,notSent:0,transit:0,
     lots:[{source:"local",arrival:0,expires:life.local,left:s.opening,quantity:s.opening}]}));
   const earlyTrips=[];
   function send(index,hour,arrival,quantity){
     if(!quantity)return;
     const site=sites[index];
     if(caps){
       const count=trial.requests[site.site].filter(r=>r.eligible<=hour).length;
       const space=projectedSpace(site,trial.starts[site.site].slice(0,count),lanes[site.site],arrival,caps[site.site]);
       earlyTrips.push({site:site.site,hour,arrival,visible:count,space,planned:quantity,sent:0});
       site.notSent+=Math.max(0,quantity-space);
       quantity=Math.min(quantity,space);
     }
     if(arrival>horizon)throw Error('Arrival beyond audit hour');
     for(const lot of stock){
       if(!quantity)break;
       if(!lot.left||lot.expires<=hour)continue;
       const n=Math.min(lot.left,quantity);
       lot.left-=n;quantity-=n;
       if(caps)earlyTrips.at(-1).sent+=n;
       if(lot.expires<=arrival)site.transit+=n;
       else site.lots.push({source:lot.source,arrival,expires:lot.expires,left:n,quantity:n});
     }
     site.notSent+=quantity;
   }
   initial.forEach((s,j)=>send(j,settings.dispatch,s.firstArrival,s.first));
   initial.forEach((s,j)=>send(j,staged.decision,s.secondArrival,s.second));
   const decisions=[];
   const remaining=initial.map((s,j)=>s.capacity-s.first-s.second+sites[j].notSent);
   for(const review of base.history){
     if(review.received){
       stock.push({source:"fresh",left:review.received,expires:review.hour+life.fresh});
       stock.sort((a,b)=>a.expires-b.expires);
     }
     if(policy==="adaptive"){
       const visible=sites.map(s=>trial.requests[s.site].filter(r=>r.eligible<=review.hour).map(r=>r.eligible));
       decisions.push(reviseShipment(review.hour,sites,visible,lanes,stock,remaining,
         initial.map(s=>s.firstArrival-settings.dispatch),caps));
     }else review.records.forEach((r,j)=>send(j,review.hour,r.arrival,r.sent));
   }
   let missing=0,delayed=0,used=0;
   for(const site of sites){
     const times=trial.starts[site.site];
     const queue=useLots(times,lanes[site.site],site.lots);
     Object.assign(site,queue);
     site.unfilled=times.length-queue.starts.length;
     site.delayed=queue.starts.filter((v,k)=>v>times[k]).length;
     missing+=site.unfilled;delayed+=site.delayed;used+=queue.starts.length;
     if(queue.starts.at(-1)>horizon)throw Error('Start beyond audit hour');
   }
   const count=(lots,expired)=>lots.reduce((n,l)=>n+((l.expires<=horizon)===expired?l.left:0),0);
   for(const s of sites){
     s.expired=count(s.lots,true);
     s.unused=count(s.lots,false);
   }
   const sum=key=>sites.reduce((n,s)=>n+s[key],0);
   const total=settings.depot+initial.reduce((n,s)=>n+s.opening,0)+base.history.reduce((n,r)=>n+r.received,0);
   const expiredDepot=count(stock,true),unusedDepot=count(stock,false);
   const transit=sum("transit"),expiredSites=sum("expired"),unusedSites=sum("unused");
   if(total!==used+expiredDepot+unusedDepot+transit+expiredSites+unusedSites)
     throw Error("Pack accounting mismatch.");
   return {label:trial.label,...(caps?{earlyTrips}:{}),...(policy==="adaptive"?{decisions}:{}),horizon,total,used,expiredDepot,transit,expiredSites,unusedDepot,unusedSites,
     notSent:sum("notSent"),originalMissing:base.missing,originalDelayed:base.delayed,missing,delayed,sites};
 });
 return {life,rows};
}

// Review decisions see eligible requests only. Already committed lots include
// consumed stock because each projection replays the queue from hour zero.
function reviseShipment(hour,sites,visible,lanes,stock,remaining,travel,caps){
 const records=sites.map((s,j)=>{
   const times=visible[j].slice(),limit=lanes[s.site];
   for(let i=limit;i<times.length;i++)times[i]=Math.max(times[i],times[i-limit]+1);
   function covered(candidate){
     const lots=s.lots.map(l=>({...l}));
     if(candidate)lots.push(candidate);
     return useLots(times,limit,lots).starts.length;
   }
   return {site:s.site,...(caps?{space:projectedSpace(s,times,limit,hour+travel[j],caps[s.site])}:{}),arrival:hour+travel[j],visible:times.length,covered,before:covered(),sent:0,byLot:[]};
 });
 // Earliest-expiring depot stock is considered first. For each destination
 // cap the offer at the extra starts possible with that lot and route.
 for(const lot of stock){
   if(!lot.left||lot.expires<=hour)continue;
   const offers=[];
   for(const [j,r] of records.entries()){
     if(!remaining[j]||lot.expires<=r.arrival)continue;
     const start=r.before+r.sent;
     if(start>=r.visible)continue;
     const end=r.covered({arrival:r.arrival,expires:lot.expires,source:lot.source,left:Math.min(remaining[j],lot.left,caps?r.space-r.sent:Infinity)});
     for(let k=start;k<end;k++)offers.push({eligible:visible[j][k],j});
   }
   offers.sort((a,b)=>a.eligible-b.eligible||a.j-b.j);
   const counts=sites.map(()=>0);
   for(const {j} of offers.slice(0,lot.left))counts[j]++;
   for(const [j,quantity] of counts.entries()){
     if(!quantity)continue;
     const r=records[j];
     const shipment={source:lot.source,arrival:r.arrival,expires:lot.expires,left:quantity,quantity};
     sites[j].lots.push(shipment);
     remaining[j]-=quantity;lot.left-=quantity;r.sent+=quantity;
     r.byLot.push({source:lot.source,quantity,expires:lot.expires});
     if(remaining[j]<0||r.covered()!==r.before+r.sent)throw Error("Shipment failed queue replay.");
   }
 }
 return {hour,usableDepot:stock.reduce((n,l)=>n+(l.expires>hour?l.left:0),0),
   sites:records.map(({covered,...r},j)=>({...r,routeRemaining:remaining[j]}))};
}
function compareExpiration(context,report,life){
 const fixed=expirationReplay(context,report,life,"compareFixed");
 const adaptive=expirationReplay(context,report,life,"adaptive");
 const changes=adaptive.rows.map((r,i)=>{
   const prior=fixed.rows[i];
   let gained=0,lost=0,longer=0,shorter=0;
   if(r.horizon!==prior.horizon||r.total!==prior.total)throw Error("Unequal comparison inputs.");
   for(const [j,s] of r.sites.entries()){
     const a=prior.sites[j].starts,b=s.starts;
     gained+=Math.max(0,b.length-a.length);lost+=Math.max(0,a.length-b.length);
     for(let k=0;k<Math.min(a.length,b.length);k++){
       if(b[k]>a[k])longer++;
       if(b[k]<a[k])shorter++;
     }
   }
   return {label:r.label,gained,lost,longer,shorter};
 });
 return {fixed,adaptive,changes};
}
if(typeof module!=="undefined")module.exports={expirationReplay,useLots,compareExpiration};
