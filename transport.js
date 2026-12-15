"use strict";
const shockEngine=typeof module==="undefined"?{requestTrials,receiveLots}:
 {requestTrials:require("./demand").requestTrials,receiveLots:require("./storage").receiveLots};

// Reconstruct departures, including the initial packs that would already
// expire on the road. The first two trips predate the new depot lot.
function routeManifest(row,site,life){
 const trips=row.earlyTrips.filter(t=>t.site===site&&t.sent).map(t=>({
   hour:t.hour,arrival:t.arrival,lots:[{quantity:t.sent,expires:life.depot}]
 }));
 for(const d of row.decisions){
   const s=d.sites.find(s=>s.site===site);
   if(s.sent)trips.push({hour:d.hour,arrival:s.arrival,lots:s.byLot.map(({quantity,expires})=>({quantity,expires}))});
 }
 return trips;
}
function travelShock(context,forecast,caps,site,departure,delay){
 if(!Object.hasOwn(caps,site)||!["Harbor","Valley","Ridge"].includes(site)||
    !Number.isInteger(delay)||delay<0||delay>48||
    ![context.settings.dispatch,...forecast.rows[0].decisions.map(d=>d.hour),
      ...forecast.rows.flatMap(r=>r.earlyTrips.map(t=>t.hour))].includes(departure))
   throw RangeError("Choose a listed site, departure and whole delay from 0 to 48 hours.");
 const {selected,lanes,extra,burstHour}=context;
 const trials=shockEngine.requestTrials(selected,lanes,extra,burstHour);
 const rows=forecast.rows.map((row,i)=>{
   const base=row.sites.find(s=>s.site===site);
   const times=trials[i].starts[site],trips=routeManifest(row,site,forecast.life);
   const opening=base.lots.find(l=>l.source==="local");
   const held=trips.find(t=>t.hour===departure);
   const affected=held?held.lots.reduce((n,l)=>n+l.quantity,0):0;
   // Compare identical cutoffs for the entire sweep. The last delivery
   // could shift by 48 hours and all remaining work can drain afterwards.
   const horizon=row.horizon+48;
   function replay(hours,detail=false){
     const lots=[opening];
     let transit=0;
     for(const trip of trips){
       const arrival=trip.arrival+(trip===held?hours:0);
       for(const l of trip.lots){
         if(l.expires<=arrival)transit+=l.quantity;
         else lots.push({...l,arrival});
       }
     }
     const result=shockEngine.receiveLots(times,lanes[site],lots,horizon,caps[site]);
     const {starts,missing,rejected,expired,unused}=result;
     const neverSent=row.expiredDepot+row.unusedDepot;
     const elsewhere=row.sites.filter(s=>s.site!==site).reduce((n,s)=>n+s.transit+s.lots.reduce((m,l)=>m+l.quantity,0),0);
     if(neverSent+elsewhere+starts.length+expired+unused+transit+rejected!==row.total)
       throw Error("Route inventory failed reconciliation.");
     let longer=0,shorter=0;
     for(let k=0;k<Math.min(starts.length,base.starts.length);k++){
       if(starts[k]>base.starts[k])longer++;
       if(starts[k]<base.starts[k])shorter++;
     }
     if(!hours&&(transit!==base.transit||rejected||starts.length!==base.starts.length||starts.some((v,k)=>v!==base.starts[k])))
       throw Error("Zero-delay replay mismatch.");
     return {hours,missing,networkMissing:row.missing-base.unfilled+missing,rejected,transit,longer,shorter,
       gained:Math.max(0,starts.length-base.starts.length),lost:Math.max(0,base.starts.length-starts.length),
       ...(detail?{...result}:{} )};
   }
   const sweep=Array.from({length:49},(_,h)=>replay(h));
   return {label:row.label,horizon,affected,plannedArrival:held?.arrival??null,
     actualArrival:held?held.arrival+delay:null,
     overtakenBy:held?trips.filter(t=>t.hour>departure&&t.arrival<held.arrival+delay).map(t=>t.hour):[],
     sweep,actual:replay(delay,true)};
 });
 return {site,departure,delay,rows};
}
if(typeof module!=="undefined")module.exports={travelShock,routeManifest};
