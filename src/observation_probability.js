"use strict";
const {replayStandby}=require("./observation_resilience");
const {delays}=require("./observation_backup");
const {interleaveSites}=require("./observation_outage");
const {clusterRequests}=require("./observation_demand");
const {study}=require("./observation_replay");
// Set bits represent failed processors 19 and 20, then failed links 19 and 20.
function failureWeights(processor,link,shared){
 if(![processor,link,shared].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw RangeError("Invalid probability");
 return Array.from({length:16},(_,mask)=>{
   let independent=1,low=0,high=1;
   for(const [i,p] of [processor,processor,link,link].entries()){
     if(mask&(1<<i)){independent*=p;high=Math.min(high,p);}
     else{independent*=1-p;low=Math.max(low,p);}
   }
   return (1-shared)*independent+shared*Math.max(0,high-low);
 });
}
function expectation(states,weights){
 if(states.length!==16||weights.length!==16||weights.some(w=>!Number.isFinite(w)||w<0)||
    Math.abs(weights.reduce((a,b)=>a+b,0)-1)>1e-10)throw RangeError("Incomplete distribution");
 let success=0,late=0,severe=0;
 for(let i=0;i<16;i++){
   const s=states[i];
   if(s.mask!==i||s.late.length!==48||s.late.some(n=>!Number.isInteger(n)||n<0||n>211))throw Error("Invalid schedule outcomes");
   for(const n of s.late){
     const w=weights[i]/48;
     if(n===0)success+=w;
     if(n>=20)severe+=w;
     late+=n*w;
   }
 }
 return {success,late,severe};
}
function enumerate(cases){
 const base=interleaveSites(study());
 const schedules=cases.map(c=>clusterRequests(base,c.site,c.start));
 const results=[];
 for(const expanded of [false,true])for(const delay of delays)for(const sharing of [false,true]){
   const states=Array.from({length:16},(_,mask)=>{
     const working=offset=>[19,20].filter((site,j)=>!(mask&(1<<(offset+j))));
     const availability={processor:working(0),link:working(2),breaks:[]};
     const maxima=[],totals=[];
     const late=cases.map((c,i)=>{
       const p=replayStandby(schedules[i],c,expanded,delay,sharing,availability);
       if(p.arrivals.length!==211||!Array.from(p.arrivals).every(Number.isInteger))throw Error("Missing arrival");
       totals.push(p.reportSteps);
       maxima.push(Math.max(...p.arrivals.map((t,j)=>t-j-1)));
       return p.arrivals.filter((t,j)=>t-j-1>24).length;
     });
     return {mask,late,maxima,totals};
   });
   results.push({expanded,delay,sharing,states});
 }
 return results;
}
module.exports={enumerate,failureWeights,expectation};
