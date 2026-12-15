"use strict";
// One fictional sealed pack per scheduled blood count. Fixed routes and queue order.
function supplyReplay(schedule,lanes,settings){
 const sites=["Harbor","Valley","Ridge"];
 const {opening,depot,dispatch}=settings;
 const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
 const perSite=typeof opening==="object"&&opening!==null&&!Array.isArray(opening);
 const keyed=x=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===sites.length&&sites.every(site=>Object.hasOwn(x,site));
 if(perSite&&!keyed(opening))throw RangeError("Specify opening stock at each site.");
 if(settings.routes!==undefined&&!keyed(settings.routes))throw RangeError("Specify all three routes.");
 if(!sites.every(site=>valid(perSite?opening[site]:opening,1000))||!valid(depot,1000)||!valid(dispatch,168))
   throw RangeError("Enter whole pack counts and a dispatch hour within the limits.");
 const travel={Harbor:1,Valley:4,Ridge:3};
 const ledger=sites.map(site=>{
   const route=settings.routes===undefined?{capacity:1000,delay:0}:settings.routes[site];
   if(!route||!valid(route.capacity,1000)||!valid(route.delay,168))
     throw RangeError("Enter whole route capacities and extra travel hours within limits.");
   return {site,arrival:dispatch+travel[site]+route.delay,capacity:route.capacity,
     opening:perSite?opening[site]:opening,ship:0,used:0,missing:0,delayed:0};
 });
 const starts=Object.fromEntries(sites.map(site=>[site,[]]));
 const jobs=schedule.encounters.map(c=>{
   const items=c.items.filter(j=>j.name==="Blood count");
   if(items.length!==1)throw Error("Expected one blood count per assigned encounter.");
   const job=items[0];
   if(!sites.includes(job.site)||!Number.isInteger(lanes[job.site])||lanes[job.site]<1)
     throw Error("Unknown site or capacity.");
   return {c,job};
 }).sort((a,b)=>a.job.start-b.job.start||a.job.eligible-b.job.eligible||a.c.caseNumber-b.c.caseNumber);
 // Starts at the shipment hour can use that shipment. For a common opening
 // level, residual demand decreases monotonically as the level rises.
 for(const s of ledger){
   const local=jobs.filter(({job})=>job.site===s.site);
   s.jobs=local.length;
   s.beforeDelivery=local.filter(({job})=>job.start<s.arrival).length;
   s.requiredLocal=Math.max(s.beforeDelivery,s.jobs-s.capacity);
 }
 let minimumOpening=Math.max(...ledger.map(s=>s.requiredLocal));
 while(ledger.reduce((n,s)=>n+Math.max(0,s.jobs-minimumOpening),0)>depot)minimumOpening++;
 // Reserve as many feasible shipments as possible, preferring shorter trips
 // among equal-total plans. The remaining jobs need local packs.
 let available=depot;
 const allocation={};
 for(const s of [...ledger].sort((a,b)=>a.arrival-b.arrival)){
   const ship=Math.min(available,s.jobs-s.requiredLocal);
   allocation[s.site]=s.jobs-ship;
   available-=ship;
 }
 const minimumTotal=Object.values(allocation).reduce((a,b)=>a+b,0);
 let remaining=depot;
 const rows=jobs.map(({c,job})=>{
   const site=job.site,stock=ledger.find(s=>s.site===site);
   const base={caseNumber:c.caseNumber,site,due:c.due,planned:job.start,originalComplete:c.complete};
   const local=stock.used<stock.opening;
   if(!local&&(!remaining||stock.ship>=stock.capacity)){
     stock.missing++;
     return {...base,source:null,start:null,complete:null,status:"Unfilled"};
   }
   if(!local){remaining--;stock.ship++;}
   stock.used++;
   const queue=starts[site];
   const slot=queue.length>=lanes[site]?queue[queue.length-lanes[site]]+1:0;
   const start=Math.max(job.start,local?0:stock.arrival,slot);
   queue.push(start);
   if(start>job.start)stock.delayed++;
   const complete=Math.max(c.complete,start+job.hours);
   return {...base,source:local?"Opening":"Depot",start,complete,
     status:complete<=c.due?"On time":c.complete<=c.due?"Newly late":"Already late"};
 });
 const count=status=>rows.filter(r=>r.status===status).length;
 return {minimumOpening,minimumTotal,allocation,travel,ledger,remaining,rows,onTime:count("On time"),newLate:count("Newly late"),
   priorLate:count("Already late"),unfilled:count("Unfilled"),
   lostOnTime:rows.filter(r=>r.originalComplete<=r.due&&r.status!=="On time").length};
}
if(typeof module!=="undefined")module.exports={supplyReplay};
