"use strict";
const receivingEngine=typeof module==="undefined"?{expirationReplay,requestTrials,receiveLots}:
 {expirationReplay:require("./expiry").expirationReplay,requestTrials:require("./demand").requestTrials,
 receiveLots:require("./storage").receiveLots};

function receivingComparison(context,report,life,storage){
 const {caps}=storage;
 const {selected,lanes,extra,burstHour}=context;
 const trials=receivingEngine.requestTrials(selected,lanes,extra,burstHour);
 const forecast=receivingEngine.expirationReplay(context,report,life,"adaptive",caps);
 const rows=forecast.rows.map((r,i)=>{
   const old=storage.policies.adaptive[i];
   if(old.total!==r.total||old.label!==r.label)throw Error("Incompatible inventory comparison.");
   let gained=0,lost=0,longer=0,shorter=0;
   const sites=r.sites.map((s,j)=>{
     const times=trials[i].starts[s.site];
     const actual=receivingEngine.receiveLots(times,lanes[s.site],s.lots,r.horizon,caps[s.site]);
     const a=old.sites[j].starts,b=actual.starts;
     if(actual.rejected||b.length!==s.starts.length||b.some((v,k)=>v!==s.starts[k])||
       actual.unused!==s.unused||actual.expired!==s.expired)throw Error("Capacity plan failed receiving replay.");
     gained+=Math.max(0,b.length-a.length);lost+=Math.max(0,a.length-b.length);
     for(let k=0;k<Math.min(a.length,b.length);k++){
       if(b[k]>a[k])longer++;
       if(b[k]<a[k])shorter++;
     }
     return {site:s.site,previousMissing:old.sites[j].missing,...actual};
   });
   return {label:r.label,previousMissing:old.missing,missing:r.missing,previousRejected:old.rejected,
     rejected:sites.reduce((n,s)=>n+s.rejected,0),gained,lost,longer,shorter,sites};
 });
 return {forecast,rows};
}
if(typeof module!=="undefined")module.exports={receivingComparison};
