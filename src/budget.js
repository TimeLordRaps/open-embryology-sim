"use strict";
const budgetScore=typeof module==="undefined"?scoreFixedPlan:require("./demand").scoreFixedPlan;

// With dispatch fixed, extra local stock cannot delay any start. Beyond the
// largest site demand, additional packs never change any scenario.
function allocateOpening(trials,lanes,original,limit,protect,guardUnfilled=true,guardSites=false){
 if(!Number.isInteger(limit)||limit<0||limit>3000||typeof protect!=="boolean"||typeof guardUnfilled!=="boolean"||typeof guardSites!=="boolean")
   throw RangeError("Enter a whole opening budget of 0 to 3,000 packs.");
 if(original.length!==3||new Set(original.map(p=>p.site)).size!==3||!trials.length||trials[0].label!=="Scheduled")
   throw Error("Expected three distinct sites and a scheduled baseline.");
 const baseline=budgetScore(trials,lanes,original);
 const peaks=original.map(p=>Math.max(...trials.map(t=>t.starts[p.site].length)));
 // Fixed shipments make each site's queue independent. Increasing its opening
 // stock can only move starts earlier or fill previously unfilled requests.
 const siteChecks=original.map((p,i)=>{
   const before=budgetScore(trials,lanes,[p]);
   let low=0,high=Math.min(peaks[i],p.opening);
   while(low<high){
     const opening=Math.floor((low+high)/2);
     const rows=budgetScore(trials,lanes,[{...p,opening}]);
     if(rows.some((r,k)=>r.missed>before[k].missed||r.unfilled>before[k].unfilled))low=opening+1;
     else high=opening;
   }
   return {site:p.site,minimum:low,before,after:null};
 });
 const siteMinimum=siteChecks.reduce((sum,s)=>sum+s.minimum,0);
 const used=Math.min(limit,peaks.reduce((n,x)=>n+x,0));
 const cache=original.map((p,i)=>{
   const low=Math.max(0,used-peaks[(i+1)%3]-peaks[(i+2)%3]);
   const table=[];
   for(let opening=low;opening<=Math.min(used,peaks[i]);opening++){
     table[opening]=budgetScore(trials,lanes,[{...p,opening}]);
   }
   return table;
 });
 let best=null,checked=0,eligible=0;
 for(let a=Math.max(0,used-peaks[1]-peaks[2]);a<=Math.min(used,peaks[0]);a++){
   const x=cache[0][a];
   for(let b=Math.max(0,used-a-peaks[2]);b<=Math.min(used-a,peaks[1]);b++){
     const c=used-a-b,y=cache[1][b],z=cache[2][c];
     checked++;
     if(guardSites&&(a<siteChecks[0].minimum||b<siteChecks[1].minimum||c<siteChecks[2].minimum))continue;
     const scheduled=x[0].missed+y[0].missed+z[0].missed;
     if(protect&&scheduled>baseline[0].missed)continue;
     let acceptable=true;
     let worst=0,unfilled=0,total=0;
     for(let i=0;i<trials.length;i++){
       const missed=x[i].missed+y[i].missed+z[i].missed;
       worst=Math.max(worst,missed);
       const missing=x[i].unfilled+y[i].unfilled+z[i].unfilled;
       if(guardUnfilled&&missing>baseline[i].unfilled){acceptable=false;break;}
       unfilled=Math.max(unfilled,missing);
       total+=missed;
     }
     if(!acceptable)continue;
     eligible++;
     if(!best||worst<best.worst||
       (worst===best.worst&&(unfilled<best.unfilled||
       (unfilled===best.unfilled&&(total<best.total||
       (total===best.total&&scheduled<best.scheduled)))))){
       best={worst,unfilled,total,scheduled,counts:[a,b,c]};
     }
   }
 }
 const plan=best?original.map((p,i)=>({...p,opening:best.counts[i]})):null;
 if(plan)siteChecks.forEach((s,i)=>{s.after=budgetScore(trials,lanes,[plan[i]]);});
 return {limit,protect,guardUnfilled,guardSites,siteMinimum,siteChecks,baseline,checked,eligible,best,plan,unallocated:plan?limit-used:null,
   rows:plan?budgetScore(trials,lanes,plan):null};
}
if(typeof module!=="undefined")module.exports={allocateOpening};
