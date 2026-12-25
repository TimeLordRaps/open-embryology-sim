"use strict";
// Local bookings are the earliest allowed starts in the optional joint queue.
function calendarReservations(selected,replay,offset){
 const aligned=(replay.selected.snapshot.week+(replay.choice.name==="Clover"?offset:0))*168-replay.arrival;
 return selected.encounters.filter(c=>c.caseNumber!==replay.choice.number).map(c=>{
   const job=c.items.find(x=>x.name==="Ultrasound");
   return {number:c.caseNumber,site:job.site,time:aligned+job.start};
 });
}
function scanCalendar(plans,offset,hour,maxHours,hold,shared,lanes=null,pairsCount=1,reservations=[],weeks=null){
 if(weeks!==null&&(!Array.isArray(weeks)||weeks.length!==4||![0,1,2,3].every(i=>Number.isInteger(weeks[i])&&weeks[i]>=14&&weeks[i]<=40&&(!i||weeks[i]>weeks[i-1]))))
   throw RangeError("Expected four increasing synthetic visit weeks from 14 through 40.");
 if(!Number.isInteger(pairsCount)||pairsCount<1||pairsCount>20||!Array.isArray(reservations)||(!lanes&&reservations.length))
   throw RangeError("Choose 1 to 20 weekly pairs and enable shared starts for network bookings.");
 const {cases,scheduledVisit}=typeof module==="undefined"?{cases:projectionTools.cases,scheduledVisit:priorTools.scheduledVisit}:
   {...require("./trajectory"),...require("./continuity")};
 if(![offset,hour,maxHours,hold].every(Number.isInteger)||Math.abs(offset)>20||hour<0||hour>168||
   maxHours<0||maxHours>168||hold<0||hold>16||typeof shared!=="boolean")
   throw RangeError("Use a whole calendar offset from -20 to 20 weeks and valid reporting settings.");
 const templates=cases.flatMap((person,i)=>person.visits.map(([week],j)=>{
   const config=plans[i][j],job=scheduledVisit(config)[config.mode]?.items.find(x=>x.name==="Ultrasound");
   if(weeks)week=weeks[j];
   const start=week+(i===1?offset:0);
   return {name:person.name,week,start,site:job?.site??null,booked:job?168*start+job.start:null,wait:0,release:job?168*(start+config.hold)+job.finish:null};
 }));
 const visits=Array.from({length:pairsCount},(_,i)=>templates.map(v=>({...v,pair:i+1,start:v.start+i,
   booked:v.site?v.booked+i*168:null,release:v.site?v.release+i*168:null}))).flat();
 const occupied=new Map(),seen=new Set();
 for(const r of reservations){
   const limit=lanes?.[r.site],key=r.site+"/"+r.time;
   if(!Number.isInteger(limit)||limit<1||limit>4||!Number.isSafeInteger(r.time)||!Number.isSafeInteger(r.number)||
      r.number<1||seen.has(r.number)||(occupied.get(key)??0)>=limit)
     throw RangeError("Invalid or conflicting network booking.");
   seen.add(r.number);
   occupied.set(key,(occupied.get(key)??0)+1);
 }
 const sites=[...new Set(visits.map(v=>v.site).filter(Boolean))].sort();
 if(lanes!==null){
   for(const site of sites){
     const limit=lanes?.[site];
     if(!Number.isSafeInteger(limit)||limit<1||limit>4)throw RangeError("Expected one to four starts per hour at "+site);
     // Stable ties follow profile order. Relative differences also work before week zero.
     const queue=visits.filter(v=>v.site===site).sort((a,b)=>a.booked-b.booked);
     for(const v of queue){
       let time=v.booked;
       while((occupied.get(site+"/"+time)??0)>=limit)time++;
       const key=site+"/"+time;
       occupied.set(key,(occupied.get(key)??0)+1);
       v.wait=time-v.booked;
       v.release+=v.wait;
     }
   }
 }
 const rows=[];
 const first=Math.min(...visits.map(v=>v.start)),last=Math.max(...visits.map(v=>v.start));
 for(let week=first;week<=last;week++){
   const now=week*168+hour;
   const arrived=visits.filter(v=>v.start*168<=now);
   const assigned=arrived.filter(v=>v.site!==null);
   const pending=(v,h,undo=0)=>Math.min(1,Math.max(0,(v.release-undo+h*168+maxHours-now)/(maxHours+1)));
   const pairs=assigned.map(v=>[pending(v,0),pending(v,hold)]);
   function sumLaw(ps){
     const mass=[1];
     for(const p of ps)for(let k=mass.length;k>=0;k--)
       mass[k]=(mass[k]??0)*(1-p)+(mass[k-1]??0)*p;
     return mass;
   }
   const mean=pairs.map(([a,b])=>(a+b)/2);
   const low=sumLaw(pairs.map(x=>x[0])),high=sumLaw(pairs.map(x=>x[1]));
   const mass=shared?low.map((p,k)=>(p+high[k])/2):sumLaw(mean);
   const bySite=Object.fromEntries(sites.map(site=>[site,assigned.reduce((n,v,i)=>n+(v.site===site?mean[i]:0),0)]));
   const originalMean=assigned.reduce((sum,v)=>sum+(pending(v,0,v.wait)+pending(v,hold,v.wait))/2,0);
   rows.push({week,now,originalMean,scheduled:visits.filter(v=>v.start===week).length,unassigned:arrived.length-assigned.length,
     bySite,mass,mean:mean.reduce((a,b)=>a+b,0),overlap:mass.slice(2).reduce((a,b)=>a+b,0)});
 }
 return {plans,offset,hour,maxHours,hold,shared,lanes,pairsCount,reservations,...(weeks?{weeks}:{}),visits,sites,rows};
}
if(typeof module!=="undefined")module.exports={scanCalendar,calendarReservations};
