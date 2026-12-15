"use strict";
const assert=require("node:assert/strict");
const {simulate,shareQueue}=require("../src/allocation_queue");
const {network}=require("../src/allocation_network");
const groups=require("../fixtures/allocation_capacity.json").groups.filter(g=>g.shift===5);
let count=0;
for(const outageDay of [1,5,10])for(const outage of [0,2,4])for(const backup of [0,4]){
 const plans=simulate(groups,{capacity:5,demand:4,surge:4,budget:2,lag:1,policy:"nearest",mode:"separate",outageDay,outage,backup,staffLoss:1,delay:2,notice:"surprise"});
 for(const plan of plans)for(const eastDemand of [0,3,10])for(const eastTravel of [0,2,4])
 for(const transferCap of [0,2,8])for(const extraTravel of [0,2,4]){
   const opts={eastDemand,eastTravel,transferCap,extraTravel,lossDay:outageDay+2,loss:8};
   const n=network(plan,opts);
   assert.deepEqual(n.bookings,network(plan,{...opts,extraTravel:1,loss:0}).bookings);
   assert.equal(n.scenarios[0].later,0);
   if(!outage||!transferCap)assert.equal(n.bookings.length,0);
   if(eastDemand===10&&outageDay===1){
     assert.equal(n.scenarios[0].saved,shareQueue(plan,opts).saved);
   }
   for(const d of plan.days){
     assert.ok(n.bookings.filter(b=>b.departure===d.day).length<=transferCap);
   }
   for(const s of n.scenarios){
     assert.equal(s.completed.filter(j=>j.transfer).length,n.bookings.length);
     const local=s.completed.filter(j=>!j.transfer);
     assert.ok(local.every(j=>j.done>=j.arrival&&j.done<=plan.jobs[j.id].done));
     assert.equal(s.saved,plan.waitDays-s.completed.reduce((v,j)=>v+j.done-j.arrival,0));
     for(const [k,site] of n.sites.entries()){
       let pending=0,incoming=0;
       const jobs=s.completed.filter(j=>j.transfer?.site===k);
       for(const j of jobs){
         assert.equal(j.transfer.arrival,j.transfer.expected+s.delay);
         assert.ok(j.done>=j.transfer.arrival&&j.transfer.expected<j.transfer.earliestLocal);
         if(s===n.scenarios[0])assert.equal(j.done,j.transfer.expected);
       }
       for(const d of s.calendars[k]){
         const available=s.lossSite===k&&d.day===opts.lossDay-1?0:site.capacity;
         pending+=d.day<10?site.demand:0;
         const own=Math.min(pending,available);
         pending-=own;
         incoming+=jobs.filter(j=>j.transfer.arrival===d.day).length;
         const served=Math.min(incoming,available-own);
         incoming-=served;
         assert.deepEqual([d.own,d.backlog,d.served,d.waiting],[own,pending,served,incoming]);
         assert.equal(jobs.filter(j=>j.done===d.day).length,served);
       }
       assert.equal(incoming+pending,0);
     }
   }
   count++;
 }
}
console.log(count,"network settings, four replays each passed");
let guardedRuns=0,reroutes=0;
for(const outageDay of [1,5,10])for(const backup of [0,2]){
 const plan=simulate(groups,{capacity:5,demand:4,surge:4,budget:2,lag:1,policy:"nearest",mode:"separate",outageDay,outage:3,backup,staffLoss:1,notice:"surprise"})[3];
 for(const transferLimit of [0,1,2,5])for(const extraTravel of [0,1,3])
 for(const eastTravel of [0,1,2,4])for(const eastDemand of [0,3,8])
 for(const loss of [0,4,12])for(const partnerSurge of [0,7]){
   const opts={guarded:true,transferLimit,extraTravel,eastTravel,eastDemand,loss,partnerSurge,
     transferCap:5,lossDay:outageDay+1};
   const guarded=network(plan,opts);
   const original=network(plan,{...opts,guarded:false});
   for(const b of guarded.bookings){
     const actual=guarded.scenarios.map(s=>s.completed[b.id].done);
     assert.equal(b.projectedWorst,Math.max(...actual));
     assert.ok(b.projectedWorst<=b.earliestLocal+transferLimit);
     assert.ok(b.earliestLocal<=plan.jobs[b.id].done);
     if(original.bookings.some(o=>o.id===b.id&&o.site!==b.site))reroutes++;
   }
   for(const s of guarded.scenarios){
     assert.ok(s.worstDelay<=transferLimit);
     if(!transferLimit)assert.equal(s.later,0);
     for(const [k,days] of s.calendars.entries()){
       const site=guarded.sites[k];
       let pending=0;
       for(const day of days){
         pending+=day.day<10?site.demand+(day.day===4?site.surge:0):0;
         assert.equal(day.own,Math.min(day.slots,pending));
         pending-=day.own;
         assert.ok(day.own+day.served<=day.slots);
       }
       assert.equal(pending,0);
     }
   }
   if(!loss&&!extraTravel)assert.deepEqual(guarded.bookings.map(b=>b.id),original.bookings.map(b=>b.id));
   guardedRuns++;
 }
}
assert.ok(reroutes>0);
for(const bad of [{transferLimit:-1},{transferLimit:6},{transferLimit:.5},{guarded:1}]){
 assert.throws(()=>network({},bad));
}
console.log(guardedRuns,"guarded settings passed,",reroutes,"different partner choices");
const {optimizeNetwork}=require("../src/allocation_network");
let searches=0,exhaustive=0,improved=0,limited=0;
for(const outage of [0,1,2,4])for(const transferCap of [0,2,4])for(const limit of [0,1])
for(const eastTravel of [0,2])for(const lossDay of [7,8]){
 const opts={capacity:5,demand:4,surge:4,budget:2,lag:1,policy:"nearest",mode:"separate",outage,staffLoss:1,
   delay:2,notice:"surprise",transferCap,extraTravel:2,lossDay,eastTravel,transferLimit:limit,guarded:true};
 const plan=simulate(groups,opts)[3];
 const route=optimizeNetwork(plan,opts);
 const baseline=network(plan,opts);
 const worst=r=>Math.min(...r.scenarios.map(s=>s.saved));
 assert.ok(worst(route)>=worst(baseline));
 improved+=Number(worst(route)>worst(baseline));
 assert.deepEqual(route.bookings,network(plan,opts,route.search.quotas).bookings);
 assert.ok(route.scenarios.every(s=>s.worstDelay<=limit));
 if(route.search.pruned)limited++;
 if(outage<=2){
   assert.equal(route.search.pruned,false);
   let optimum=-Infinity;
   function enumerate(index,quotas){
     if(index===outage){
       optimum=Math.max(optimum,worst(network(plan,opts,quotas)));
       return;
     }
     for(let w=0;w<=transferCap;w++)for(let e=0;e<=transferCap-w;e++)
       enumerate(index+1,{...quotas,[plan.ledger[index].day]:[w,e]});
   }
   enumerate(0,{});
   assert.equal(worst(route),optimum);
   exhaustive++;
 }
 searches++;
}
assert.ok(limited>0&&improved>0);
console.log({searches,exhaustive,limited,improved});
{
 const {onlineNetwork,decideToday}=require("../src/allocation_network");
 const base={capacity:5,demand:4,budget:2,lag:1,policy:"nearest",mode:"separate",staffLoss:1,delay:2,notice:"surprise",extraTravel:2,lossDay:7};
 let checked=0,active=0;
 for(const demand of [4,8])
 for(const outageDay of [1,2,3])for(const outage of [0,1,2])
 for(const transferCap of [0,2,4])for(const transferLimit of [0,1])for(const backup of [0,2]){
   const settings={...base,demand,outageDay,outage,transferCap,transferLimit,backup};
   const plans=[0,12].map(surge=>simulate(groups,{...settings,surge})[2]);
   assert.equal(plans[1].days[4].arrivals-plans[0].days[4].arrivals,12);
   const [a,b]=plans.map(plan=>onlineNetwork(plan,settings));
   assert.deepEqual(a.decisions,b.decisions);
   assert.equal(a.decisions.length,outage);
   if(a.bookings.length)active++;
   for(const [i,route] of [a,b].entries()){
     assert.deepEqual(route.bookings,route.decisions.flatMap(d=>d.bookings));
     for(const r of route.scenarios){
       assert.equal(r.completed.length,plans[i].jobs.length);
       assert.ok(r.worstDelay<=transferLimit);
     }
   }
   checked++;
 }
 assert.ok(active>0);
 assert.throws(()=>decideToday([{arrivals:1,served:0}],()=>0,[0],{},base),/Calendar/);
 assert.throws(()=>decideToday([{arrivals:0,served:0}],()=>1,[0],{},{transferCap:Infinity}),/cap/);
 console.log({checked,active});
}
{
 const {onlineNetwork,routeScore}=require("../src/allocation_network");
 let pairs=0,changed=0,active=0;
 for(const outageDay of [1,3,5,8])for(const outage of [1,2,4])
 for(const demand of [4,8])for(const backup of [0,2])for(const staffLoss of [0,2,5]){
   const settings={capacity:5,demand,surge:4,budget:2,lag:1,policy:"nearest",mode:"separate",outageDay,outage,backup,staffLoss,transferCap:4,extraTravel:2,lossDay:7,eastTravel:2};
   const p=simulate(groups,settings)[2];
   const known=onlineNetwork(p,settings);
   const late=onlineNetwork(p,{...settings,sameDayStaff:true});
   // Construct an independent calendar with the same history but fully
   // staffed normal shifts after closure. Reserved repeats use today's slots.
   const prefix=p.days.slice(0,outageDay-1+outage);
   const days=prefix.map(d=>({...d}));
   const jobs=p.jobs.filter(j=>j.arrival<days.length).map(j=>({...j}));
   let head=jobs.findIndex(j=>j.done>=days.length);
   while(head>=0&&head<jobs.length){
     const day=days.length;
     days.push({day,arrivals:0,available:5,served:0});
     for(let i=0;i<5&&head<jobs.length;i++)jobs[head++].done=day;
   }
   const reference=onlineNetwork({days,jobs,ledger:p.ledger},settings);
   assert.deepEqual(late.decisions,reference.decisions);
   if(!staffLoss)assert.deepEqual(known,late);
   if(late.bookings.length)active++;
   if(JSON.stringify(known.bookings)!==JSON.stringify(late.bookings)){
     if(!changed)console.log({settings,known:routeScore(known),late:routeScore(late)});
     changed++;
   }
   for(const r of late.scenarios)assert.equal(r.worstDelay,0);
   pairs++;
 }
 assert.ok(changed>0);
 console.log({pairs,active,changed});
}
