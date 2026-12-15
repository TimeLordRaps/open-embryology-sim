"use strict";
const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {links}=require("../src/access_plan");
const {surgePlan,pairedSurge}=require("../src/surge");
const sites=["Harbor","Valley","Ridge"];
const required=access("Harbor",24).map(s=>s.name);
let checked=0,changed=0;
for(const starts of [1,2,4])for(const [delay,alternative] of [[0,6],[6,0],[2,2],[0,168]]){
 const input={cases:Array.from({length:100},(_,i)=>({origin:sites[i%3],arrival:Math.floor(i/5),
   deadline:24,budget:i%11===0?0:40,required})),lanes:Object.fromEntries(sites.map(k=>[k,starts])),outage:null,delay};
 const {delayReplay:rows,routeImpact,delayMetrics}=pairedSurge(input,access,null,starts,alternative);
 const original=surgePlan(input,access).selected.encounters;
 const next=surgePlan({...input,delay:alternative},access).selected.encounters;
 const jobs=original.flatMap(c=>c.items.map(j=>{
   const origin=input.cases[c.caseNumber-1].origin;
   const eligible=c.arrival+(origin===j.site?0:links[origin][j.site][1]+alternative);
   return {id:c.caseNumber,eligible,key:j.site+"/"+j.name,hours:j.hours,frozen:eligible+j.wait+j.hours};
 }));
 const guardedJobs=rows.flatMap(r=>{
   const c=input.cases[r.request-1];
   assert.deepEqual(r.protectedSites.map(j=>j.service),required);
   const partners=new Set(r.protectedSites.map(j=>j.site).filter(s=>s!==c.origin));
   assert(partners.size<=1);
   let cost=partners.size?links[c.origin][[...partners][0]][0]:0;
   const tasks=r.protectedSites.map(({service,site})=>{
     const record=access(site,c.deadline).find(s=>s.name===service);
     assert(Number.isInteger(record.hours)&&Number.isInteger(record.cost));
     cost+=record.cost;
     return {id:r.request,eligible:c.arrival+(site===c.origin?0:links[c.origin][site][1]+alternative),
       key:site+"/"+service,hours:record.hours};
   });
   assert(cost<=c.budget);
   assert.equal(r.protectedCost,cost);
   assert.equal(r.arrival,c.arrival);
   assert.equal(r.originalCost,original.find(e=>e.caseNumber===r.request).cost);
   assert.equal(r.replannedCost,next.find(e=>e.caseNumber===r.request).cost);
   return tasks;
 });
 function assignSlots(jobs){
 const occupied=new Map();
 for(const job of jobs.sort((a,b)=>a.eligible-b.eligible||a.id-b.id)){
   let hour=job.eligible;
   while(occupied.get(job.key+"/"+hour)===starts)hour++;
   const slot=job.key+"/"+hour;
   occupied.set(slot,(occupied.get(slot)||0)+1);
   job.finish=hour+job.hours;
 }
 }
 assignSlots(jobs);
 assignSlots(guardedJobs);
 assert.deepEqual(rows.map(r=>r.request),original.map(c=>c.caseNumber));
 for(const r of rows){
   const tasks=jobs.filter(j=>j.id===r.request);
   assert.equal(r.protectedFinish,Math.max(...guardedJobs.filter(j=>j.id===r.request).map(j=>j.finish)));
   if(r.requeued<=r.due)assert(r.protectedFinish<=r.due);
   assert.equal(r.fixedWait,Math.max(...tasks.map(j=>j.frozen)));
   assert.equal(r.requeued,Math.max(...tasks.map(j=>j.finish)));
   assert.equal(r.replanned,next.find(c=>c.caseNumber===r.request).complete);
   if(delay===alternative)assert.equal(r.current,r.requeued);
   checked++;
   if(r.fixedWait!==r.requeued)changed++;
 }
 for(const [method,m] of Object.entries(delayMetrics)){
   const end=rows.map(r=>r[method]);
   const overdue=end.map((finish,i)=>Math.max(0,finish-original[i].due));
   const cost=method==="protectedFinish"?"protectedCost":method==="replanned"?"replannedCost":"originalCost";
   assert.deepEqual(m,{assigned:original.length,late:overdue.filter(x=>x>0).length,
     lateHours:overdue.reduce((a,b)=>a+b),worstHours:Math.max(...overdue),
     cost:rows.reduce((s,r)=>s+r[cost],0),
     elapsedHours:end.reduce((s,t,i)=>s+t-original[i].arrival,0)});
 }
 for(const site of routeImpact){
   const ids=input.cases.flatMap((c,i)=>c.origin===site.origin?[i+1]:[]);
   const assigned=original.filter(c=>ids.includes(c.caseNumber));
   assert.equal(site.total,ids.length);
   assert.equal(site.unassigned,ids.length-assigned.length);
   const gained=[],lost=[];
   let before=0,after=0;
   for(const c of assigned){
     const request=c.caseNumber;
     const other=next.find(x=>x.caseNumber===request);
     const oldLate=Math.max(0,...jobs.filter(j=>j.id===request).map(j=>j.finish-c.due));
     before+=oldLate;
     after+=other.late;
     const route=x=>x.items.map(j=>j.name+"/"+j.site).sort().join("|");
     const event={request,rerouted:route(c)!==route(other)};
     if(oldLate&&!other.late)gained.push(event);
     if(!oldLate&&other.late)lost.push(event);
   }
   assert.deepEqual(site.newlyLate,lost);
   assert.deepEqual(site.newlyOnTime,gained);
   const group=rows.filter(r=>r.origin===site.origin);
   assert.deepEqual(site.recovered,group.filter(r=>r.protectedFinish<=r.due&&r.requeued>r.due).map(r=>r.request));
   assert.equal(site.protectedHours,group.reduce((s,r)=>s+Math.max(0,r.protectedFinish-r.due),0));
   assert.equal(site.originalHours,before);
   assert.equal(site.replannedHours,after);
 }
 assert.throws(()=>pairedSurge(input,access,null,starts,169));
}
assert(changed>0);
const empty={cases:[{origin:"Harbor",arrival:0,deadline:12,budget:0,required}],
 lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
for(const m of Object.values(pairedSurge(empty,access,null,1,2).delayMetrics))
 assert.deepEqual(m,{assigned:0,late:0,lateHours:0,worstHours:null,cost:0,elapsedHours:0});
assert.equal(pairedSurge(empty,access,null,2,2).delayMetrics,null);
console.log(checked,"assigned requests checked against hourly slots,",changed,"changed from fixed waits");
