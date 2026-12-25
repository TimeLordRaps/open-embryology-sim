"use strict";
const assert=require("node:assert/strict");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const plans=["Harbor","Ridge"].map(origin=>Array.from({length:4},()=>({...firstPlan,origin,outage:origin==="Harbor"?"Ridge":null})));
const close=(a,b)=>assert(Math.abs(a-b)<1e-10);
for(const shared of [false,true]){
 const c=scanCalendar(plans,0,48,1,16,shared);
 assert.equal(c.visits.length,8);
 assert.equal(c.rows[0].overlap,shared?.5:.25);
 assert.deepEqual(c.rows[0].bySite,{Harbor:.5,Ridge:.5});
 for(const r of c.rows){
   const jobs=c.visits.filter(v=>v.start*168<=r.now&&v.site);
   const hist=Array(jobs.length+1).fill(0);
   function enumerate(i,n,common){
     if(i===jobs.length){hist[n]++;return;}
     for(const hold of shared?[common]:[0,16])for(const delay of [0,1])
       enumerate(i+1,n+Number(jobs[i].release+hold*168+delay>r.now),common);
   }
   for(const h of shared?[0,16]:[0])enumerate(0,0,h);
   const total=hist.reduce((a,b)=>a+b);
   hist.forEach((v,k)=>close(v/total,r.mass[k]));
   close(hist.reduce((s,v,k)=>s+v*k,0)/total,r.mean);
   close(Object.values(r.bySite).reduce((a,b)=>a+b,0),r.mean);
 }
}
const first=scanCalendar(plans,0,0,0,0,false).visits[0];
const hour=first.release-168*first.start;
assert.equal(scanCalendar(plans,2,hour,1,0,false).rows[0].mean,.5);
assert.equal(scanCalendar(plans,2,hour,0,0,false).rows[0].mean,0);
plans[1][0].budget=0;
const shifted=scanCalendar(plans,-2,0,0,0,false);
assert.equal(shifted.rows[0].week,10);
assert.equal(shifted.rows[0].unassigned,1);
assert.equal(shifted.rows[0].mean,0);
assert.throws(()=>scanCalendar(plans,21,0,0,0,false));
const jointPlans=[0,1].map(()=>Array.from({length:4},()=>({...firstPlan})));
const one={Harbor:1,Ridge:1,Valley:1};
const base=scanCalendar(jointPlans,0,11,0,0,false);
const queued=scanCalendar(jointPlans,0,11,0,0,false,one);
assert.equal(base.rows[0].mean,0);
assert.equal(queued.rows[0].mean,1);
assert.equal(queued.visits[4].wait,1);
assert.equal(queued.visits[0].wait,0);
assert.equal(scanCalendar(jointPlans,0,12,0,0,false,one).rows[0].mean,0);
assert.equal(scanCalendar(plans,0,11,0,0,false,one).visits.some(v=>v.wait),false);
assert.throws(()=>scanCalendar(jointPlans,0,11,0,0,false,{Ridge:0}));
for(let offset=-20;offset<=20;offset++)for(const shared of [true,false]){
 const reference=scanCalendar(jointPlans,offset,11,6,8,shared);
 for(const limit of [1,2,3,4]){
   const c=scanCalendar(jointPlans,offset,11,6,8,shared,{...one,Ridge:limit});
   const slots=new Map();
   for(const v of [...c.visits].sort((a,b)=>a.booked-b.booked)){
     let t=v.booked;
     while((slots.get(t)??0)>=limit)t++;
     slots.set(t,(slots.get(t)??0)+1);
     assert.equal(v.booked+v.wait,t);
   }
   c.rows.forEach((r,i)=>{
     const before=reference.rows[i];
     close(r.originalMean,before.mean);
     assert(r.mean>=before.mean-1e-12&&r.overlap>=before.overlap-1e-12);
     if(limit>1)assert.deepEqual(r,before);
   });
 }
}
console.log("328 calendar comparisons, release boundaries and appointment counts passed");
const {calendarReservations}=require("../src/scan_calendar");
const sample={encounters:[1,2,3].map(number=>({caseNumber:number,items:[{name:"Ultrasound",site:"Ridge",start:2+number}]}))};
const replay={choice:{number:2,name:"Clover"},arrival:0,selected:{snapshot:{week:12}}};
const reserved=calendarReservations(sample,replay,0);
assert.deepEqual(reserved.map(r=>r.number),[1,3]);
assert.equal(calendarReservations(sample,replay,-2)[0].time,reserved[0].time-336);
const large=scanCalendar(jointPlans,0,11,4,8,true,one,20,reserved);
assert.equal(large.visits.length,160);
assert.equal(large.visits[0].wait,1);
assert.equal(large.visits[4].wait,3);
const busy=new Set(reserved.map(r=>r.time));
for(const v of [...large.visits].sort((a,b)=>a.booked-b.booked)){
 const actual=v.booked+v.wait;
 assert(!busy.has(actual));
 for(let t=v.booked;t<actual;t++)assert(busy.has(t));
 busy.add(actual);
}
for(const r of large.rows){
 close(r.mass.reduce((x,y)=>x+y),1);
 close(r.mass.reduce((x,y,i)=>x+i*y,0),r.mean);
}
for(const n of [0,21,1.5])assert.throws(()=>scanCalendar(jointPlans,0,0,0,0,true,one,n));
assert.throws(()=>scanCalendar(jointPlans,0,0,0,0,true,one,1,[reserved[0],reserved[0]]));
assert.throws(()=>scanCalendar(jointPlans,0,0,0,0,true,one,1,[reserved[0],{...reserved[0],number:99}]));
console.log("160 visits, alignment, case exclusion, first free starts and mass conservation passed");
