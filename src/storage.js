"use strict";
const storageTrials=typeof module==="undefined"?requestTrials:require("./demand").requestTrials;

// Expire stock, receive deliveries, then start queued work. The receiving
// peak includes packs used later in the very same hour.
function receiveLots(times,limit,lots,horizon,capacity){
 const incoming=lots.filter(l=>l.quantity>0).sort((a,b)=>a.arrival-b.arrival||a.expires-b.expires);
 const shelf=[],starts=[],receipts=[];
 let level=0,peak=0,peakHour=null,rejected=0,expired=0,index=0,hour=0;
 while(hour<=horizon){
   for(const l of shelf)if(l.expires<=hour){expired+=l.left;level-=l.left;l.left=0;}
   const before=level;
   let offered=0,overflow=0;
   while(index<incoming.length&&incoming[index].arrival===hour){
     const l=incoming[index++];
     if(l.expires<=hour)throw Error("Unusable lot in arrival manifest.");
     const left=Math.min(capacity-level,l.quantity);
     offered+=l.quantity;overflow+=l.quantity-left;level+=left;
     if(left)shelf.push({expires:l.expires,left});
   }
   if(offered){
     shelf.sort((a,b)=>a.expires-b.expires);
     rejected+=overflow;
     if(level>peak){peak=level;peakHour=hour;}
     receipts.push({hour,before,offered,overflow,level});
   }
   for(let n=0;n<limit&&level&&times[starts.length]<=hour;n++){
     const lot=shelf.find(l=>l.left);
     lot.left--;level--;starts.push(hour);
   }
   const nextArrival=incoming[index]?.arrival??Infinity;
   const nextJob=level&&starts.length<times.length?Math.max(hour+1,times[starts.length]):Infinity;
   const nextExpiry=shelf.reduce((t,l)=>l.left?Math.min(t,l.expires):t,Infinity);
   hour=Math.min(nextArrival,nextJob,nextExpiry);
 }
 if(index!==incoming.length||incoming.reduce((n,l)=>n+l.quantity,0)!==starts.length+expired+rejected+level)
   throw Error("Site pack accounting failed.");
 return {peak,peakHour,rejected,expired,unused:level,starts,receipts,missing:times.length-starts.length,
   delayed:starts.filter((v,i)=>v>times[i]).length};
}
function storageReplay(context,comparison,caps){
 const {selected,lanes,extra,burstHour}=context;
 const trials=storageTrials(selected,lanes,extra,burstHour);
 const minimum={};
 const policies={};
 for(const key of ["fixed","adaptive"]){
   policies[key]=comparison[key].rows.map((row,i)=>{
     const sites=row.sites.map(s=>{
       const cap=caps[s.site],times=trials[i].starts[s.site];
       const initial=s.lots.find(l=>l.source==="local").quantity;
       if(!Number.isInteger(cap)||cap<initial||cap>3000)
         throw RangeError(s.site+" needs space for its "+initial+" opening packs. Enter a whole capacity up to 3,000.");
       const run=n=>receiveLots(times,lanes[s.site],s.lots,row.horizon,n);
       const full=run(Infinity);
       if(full.starts.length!==s.starts.length||full.starts.some((v,k)=>v!==s.starts[k])||
          full.expired!==s.expired||full.unused!==s.unused)throw Error("Unrestricted storage replay mismatch.");
       minimum[s.site]=Math.max(minimum[s.site]??0,full.peak);
       const limited=cap>=full.peak?full:run(cap);
       return {site:s.site,required:full.peak,requiredHour:full.peakHour,originalMissing:full.missing,...limited};
     });
     const sum=field=>sites.reduce((n,s)=>n+s[field],0);
     const used=sites.reduce((n,s)=>n+s.starts.length,0);
     const expired=row.expiredDepot+row.transit+sum("expired");
     const unused=row.unusedDepot+sum("unused");
     const rejected=sum("rejected");
     if(used+expired+unused+rejected!==row.total)throw Error("Network pack accounting failed.");
     return {label:row.label,sites,used,expired,unused,rejected,total:row.total,originalMissing:row.missing,
       missing:sum("missing"),delayed:sum("delayed")};
   });
 }
 return {caps,minimum,policies};
}
if(typeof module!=="undefined")module.exports={storageReplay,receiveLots};
