"use strict";
const periodTools=typeof module==="undefined"?{periodPackets,mergeSiteMoments,poolSites}:require("./cohort");

// Combine only the new evaluation observations. Each site has one
// historical comparison group shared across all periods.
function periodWindow(blocks){
 if(!Array.isArray(blocks)||!blocks.length)throw RangeError("Missing observation periods.");
 const first=blocks[0];
 for(const block of blocks){
   if(block.length!==first.length)throw RangeError("Site roster changed.");
   periodTools.poolSites(block);
 }
 return first.map((p,i)=>{
   const site=blocks.map(block=>block[i]);
   for(const q of site){
     if(q.site!==p.site||q.metric!==p.metric)throw RangeError("Site roster changed.");
     for(const key of ["growth","noise"])for(const field of ["count","mean","scatter"])
       if(q.history[key][field]!==p.history[key][field])throw RangeError("Historical reference changed.");
   }
   const merge=key=>periodTools.mergeSiteMoments(site,"current",key);
   return {site:p.site,metric:p.metric,history:p.history,current:{noise:merge("noise"),growth:merge("growth")}};
 });
}
// One-sided runs in either direction. A gap, reversal or weak observation
// breaks the run. The rule never receives the simulated intervention dates.
function adaptiveSignal(current,previous,cutoff=3.5){
 if(!Number.isFinite(cutoff)||cutoff<2||cutoff>6)throw RangeError("Choose an adaptive cutoff from 2 to 6.");
 if(current.status==="Unknown"||!Number.isFinite(current.distance))
   return {status:"Unknown",evidence:0,direction:0,route:null};
 const magnitude=Math.abs(current.distance);
 const direction=magnitude>1.5?Math.sign(current.distance):0;
 const carry=direction&&previous?.direction===direction?previous.evidence:0;
 const evidence=carry+Math.max(0,magnitude-1.5);
 const route=magnitude>=cutoff?"Immediate":evidence>=cutoff?"Accumulated":null;
 return {status:route?"Flagged":"No flag",evidence,direction,route};
}

// Score only after all decisions. A wrong-direction flag cannot earn
// detection credit. Missed and unassessable cases have no numeric delay.
function detectionTiming(rounds,site,key,method,change){
 const active=rounds.filter(r=>change!==0&&r.changedSites>0&&site<=r.changedSites);
 const flag=r=>r[method][site][key].status==="Flagged";
 const sign=r=>method==="adaptive"?r.adaptive[site][key].direction:
   Math.sign(r[method==="confirmed"?"current":method][site][key].distance);
 const hit=active.find(r=>flag(r)&&sign(r)===Math.sign(change));
 const unavailable=active.filter(r=>r[method][site][key].status==="Unknown").length;
 const outside=rounds.filter(r=>!active.includes(r)&&flag(r)).map(r=>r.period);
 const status=!active.length?"No change":hit?"Detected":unavailable?"Incomplete":"Missed";
 return {status,delay:hit?hit.period-active[0].period:null,unavailable,outside,
   opposite:active.filter(r=>flag(r)&&sign(r)!==Math.sign(change)).map(r=>r.period)};
}
function periodStudy(options,duration=4,windowSize=2,cutoff=3.5){
 if(!Number.isInteger(duration)||duration<0||duration>4||!Number.isInteger(windowSize)||windowSize<1||windowSize>6)
   throw RangeError("Choose zero to four changed periods and a window of one to six periods.");
 const blocks=[],rounds=[];
 const sites=options.siteCount??16,changed=options.changedSites??sites;
 function read(packets){
   return [periodTools.poolSites(packets),...packets.map(p=>periodTools.poolSites([p]))];
 }
 function confirm(now,prior){
   return now.map((row,i)=>{
     function signal(key){
       const a=prior?.[i][key],b=row[key];
       if(!a||a.status==="Unknown"||b.status==="Unknown")return {status:"Unknown"};
       const hit=a.status==="Flagged"&&b.status==="Flagged"&&Math.sign(a.distance)===Math.sign(b.distance);
       return {status:hit?"Flagged":"No flag"};
     }
     return {noise:signal("noise"),growth:signal("growth")};
   });
 }
 for(let period=1;period<=6;period++){
   const changedSites=period>=3&&period<3+duration?changed:0;
   const block=periodTools.periodPackets({...options,changedSites},period);
   blocks.push(block);
   const current=read(block);
   const rolling=read(periodWindow(blocks.slice(-windowSize)));
   const confirmed=confirm(current,rounds.at(-1)?.current);
   const adaptive=current.map((row,i)=>{
     const prior=rounds.at(-1)?.adaptive[i];
     return {noise:adaptiveSignal(row.noise,prior?.noise,cutoff),growth:adaptiveSignal(row.growth,prior?.growth,cutoff)};
   });
   rounds.push({period,changedSites,current,rolling,confirmed,adaptive});
 }
 const changes={noise:options.actual**2-(options.priorSpread??5)**2,growth:options.persistence-(options.priorCorrelation??0)};
 const timing=Array.from({length:sites+1},(_,site)=>Object.fromEntries(["noise","growth"].map(key=>
   [key,Object.fromEntries(["current","rolling","confirmed","adaptive"].map(method=>
     [method,detectionTiming(rounds,site,key,method,changes[key])]))])));
 return {version:"0.68.0",timing,cutoff,scope:"Fictional six-period comparison. Index zero is pooled. Other indices are hospital numbers.",
   options:{...options},duration,windowSize,rounds};
}
if(typeof module!=="undefined")module.exports={periodWindow,periodStudy,adaptiveSignal,detectionTiming};
