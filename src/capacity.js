"use strict";
const capacityNetwork=typeof module==="undefined"?{links,enumerateAccess}:require("./access_plan.js");

// One first-come queue per site and service. Start capacity is separate from reporting time.
function queueSchedule(cases,plans,lanes){
 const encounters=plans.map((plan,i)=>({caseNumber:i+1,arrival:cases[i].arrival,
   due:cases[i].arrival+cases[i].deadline,cost:plan.cost,partner:plan.partner,fee:plan.fee,
   items:plan.items.map(s=>({...s,caseNumber:i+1,eligible:cases[i].arrival+(s.ready-s.hours)}))}));
 const jobs=encounters.flatMap(c=>c.items).sort((a,b)=>a.eligible-b.eligible||a.caseNumber-b.caseNumber);
 const queues=new Map();
 for(const job of jobs){
   const key=job.site+"/"+job.name;
   if(!queues.has(key))queues.set(key,Array(lanes[job.site]).fill(0));
   const free=queues.get(key),lane=free.indexOf(Math.min(...free));
   job.lane=lane+1;
   job.start=Math.max(job.eligible,free[lane]);
   job.wait=job.start-job.eligible;
   job.finish=job.start+job.hours;
   free[lane]=job.start+1;
 }
 let cost=0,maxLate=0,late=0,totalElapsed=0;
 for(const c of encounters){
   c.complete=Math.max(...c.items.map(s=>s.finish));
   c.late=Math.max(0,c.complete-c.due);
   cost+=c.cost;
   totalElapsed+=c.complete-c.arrival;
   maxLate=Math.max(maxLate,c.late);
   if(c.late)late++;
 }
 return {encounters,cost,maxLate,late,totalElapsed};
}
function capacityOptions(input,lookup,limit){

 const {cases,lanes,outage,delay}=input;
 const sites=Object.keys(capacityNetwork.links);
 if(!Array.isArray(cases)||cases.length<1||cases.length>limit)throw Error("Use 1 to "+limit+" encounters.");
 if(!lanes||sites.some(site=>!Number.isInteger(lanes[site])||lanes[site]<1||lanes[site]>4))
   throw Error("Set one to four starts per hour for each site.");
 const options=cases.map(c=>{
   if(!Number.isInteger(c.arrival)||c.arrival<0||c.arrival>168)throw Error("Arrivals must be whole hours from 0 to 168.");
   return capacityNetwork.enumerateAccess({...c,outage,delay},lookup).plans.filter(p=>p.cost<=c.budget);
 });
 return options;
}
function capacityPlan(input,lookup){
 const {cases,lanes}=input;
 const options=capacityOptions(input,lookup,4);
 const unavailable=options.flatMap((plans,i)=>plans.length?[]:[i+1]);
 if(unavailable.length)return {unavailable,checked:0,independent:null,queued:null,best:null};
 const solo=options.map((plans,i)=>plans.find(p=>p.ready<=cases[i].deadline)??plans.reduce((a,b)=>a.ready<=b.ready?a:b));
 const independent=solo.map((p,i)=>({cost:p.cost,elapsed:p.ready,late:Math.max(0,p.ready-cases[i].deadline)}));
 const queued=queueSchedule(cases,solo,lanes);
 let best=null,checked=0;
 function visit(chosen){
   if(chosen.length<cases.length){
     for(const p of options[chosen.length])visit([...chosen,p]);
     return;
   }
   const candidate=queueSchedule(cases,chosen,lanes);
   checked++;
   // Minimize worst lateness. When all are on time, minimize cost and then elapsed time.
   if(!best||candidate.maxLate<best.maxLate||
      (candidate.maxLate===best.maxLate&&(candidate.cost<best.cost||
      (candidate.cost===best.cost&&candidate.totalElapsed<best.totalElapsed))))best=candidate;
 }
 visit([]);
 return {unavailable,checked,independent,queued,best};
}
if(typeof module!=="undefined")module.exports={capacityPlan,queueSchedule,capacityOptions};

