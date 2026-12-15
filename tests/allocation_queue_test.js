"use strict";
const {simulate}=require("../src/allocation_queue");
const data=require("../fixtures/allocation_capacity.json");
const assert=require("node:assert/strict");
let n=0;
for(const shift of data.shifts)for(const mode of ["separate","shared"])for(const policy of ["nearest","order"])
for(const [capacity,demand,surge] of [[5,4,4],[1,12,24],[12,0,0],[3,3,0],[6,7,18]])
for(const budget of [0,2,8])for(const lag of [0,1,2,3]){
 const groups=data.groups.filter(g=>g.shift===shift);
 const masked=groups.map(g=>({rows:g.rows.map(r=>new Proxy(r,{get(target,key){
   if(key==="shared"||key==="separate")assert.ok(lag<=1&&key===mode);
   return target[key];
 }}))}));
 const plans=simulate(masked,{capacity,demand,surge,budget,lag,policy,mode});
 for(const [i,p] of plans.entries()){
   assert.equal(p.jobs.length,10*demand+surge);
   assert.equal(p.days.at(-1).pending,0);
   assert.equal(p.days.reduce((s,d)=>s+d.returned,0),p.used);
   assert.equal(p.extraDays,p.days.reduce((s,d)=>s+d.pending,0)-plans[0].days.reduce((s,d)=>s+d.pending,0));
   if(i===3){
     assert.ok(p.maxDelay<=1);
     assert.equal(p.late,0);
   }
   if(i<2)assert.equal(p.delayed,0);
   if(lag>1)assert.deepEqual([p.misses,p.alarms,p.late],[plans[0].misses,plans[0].alarms,p.used]);
   for(const [j,job] of p.jobs.entries()){
     assert.ok(job.done>=plans[0].jobs[j].done&&job.done>=job.arrival);
     if(j)assert.ok(job.done>=p.jobs[j-1].done);
   }
   for(const d of p.days){
     assert.ok(d.other+d.served<=capacity&&d.served<=d.requested&&d.requested<=budget);
     assert.equal(d.pending,(p.days[d.day-1]?.pending??0)+d.arrivals-d.other);
   }
   if(i===2&&capacity>=budget&&lag<=1){
     const original=data.results.find(r=>r.shift===shift&&r.budget===budget&&r.policy===policy&&r.mode===mode);
     assert.deepEqual([p.used,p.misses,p.alarms],[original.used,original.misses,original.alarms]);
   }
 }
 n++;
}
console.log(n,"queue scenarios passed");
const groups=data.groups.filter(g=>g.shift===5);
let checks=0;
// Independently replay each possible repeat count today. Drain current
// requests with all slots on later days and no new arrivals.
for(const capacity of [1,2,5,12])for(const demand of [0,1,4,12])
for(const surge of [0,4,24])for(const limit of [0,1,2,3,4,5])for(const lag of [0,1,2,3]){
 const settings={capacity,demand,surge,budget:8,lag,mode:"separate",policy:"nearest",limit};
 const [base,spare,,adaptive]=simulate(groups,settings);
 assert.ok(adaptive.maxDelay<=limit);
 if(lag>1)assert.equal(adaptive.used,0);
 if(!limit&&lag<=1)assert.deepEqual(adaptive.cases,spare.cases);
 for(const d of adaptive.days.slice(0,10)){
   const waiting=adaptive.jobs.filter(j=>j.arrival<=d.day&&j.done>=d.day);
   let expected=0;
   if(lag<=1)for(let r=0;r<=Math.min(capacity,d.requested);r++){
     const q=waiting.slice();
     let day=d.day,ok=true;
     while(q.length){
       for(const j of q.splice(0,day===d.day?capacity-r:capacity)){
         if(day-base.jobs[j.id].done>limit)ok=false;
       }
       day++;
     }
     if(ok)expected=r;
   }
   assert.equal(d.served,expected);
   checks++;
 }
}
for(const limit of [null,NaN,-1,1.5,6]){
 assert.throws(()=>simulate(groups,{capacity:5,demand:4,surge:4,budget:2,lag:1,mode:"shared",policy:"order",limit}),RangeError);
}
console.log(checks,"adaptive daily decisions matched exhaustive replay");
let replays=0;
for(const capacity of [1,3,5,8])for(const demand of [0,2,4,9])
for(const outageDay of [1,5,10])for(const outage of [1,2,4])
for(const staffLoss of [0,1,5])for(const limit of [0,1,3]){
 const settings={capacity,demand,surge:4,budget:4,lag:1,mode:"separate",policy:"nearest",
   limit,staffLoss,outageDay,outage,delay:2,delayDay:4};
 const [base,,,adaptive]=simulate(groups,settings);
 const surprise=simulate(groups,{...settings,notice:"surprise"})[3];
 const ordinary=simulate(groups,{...settings,outage:0,delay:0})[3];
 assert.equal(adaptive.breaches,0);
 assert.equal(adaptive.late,0);
 assert.equal(surprise.breaches,surprise.jobs.filter((j,i)=>j.done-base.jobs[i].done>limit).length);
 const slots=d=>d>=outageDay-1&&d<outageDay-1+outage?0:d<10&&d%2?Math.max(0,capacity-staffLoss):capacity;
 for(const d of adaptive.days.slice(0,10)){
   if(d.day<outageDay-1)assert.equal(surprise.days[d.day].served,ordinary.days[d.day].served);
   assert.equal(d.available,slots(d.day));
   let expected=0;
   if(d.day!==3)for(let repeats=0;repeats<=Math.min(slots(d.day),d.requested);repeats++){
     let day=d.day,room=slots(day)-repeats,ok=true;
     for(const job of adaptive.jobs.filter(j=>j.done>=d.day)){
       while(day<job.arrival||room===0)room=slots(++day);
       room--;
       if(day>base.jobs[job.id].done+limit)ok=false;
     }
     if(ok)expected=repeats;
   }
   assert.equal(d.served,expected,JSON.stringify({settings,d,expected}));
   replays++;
 }
}
console.log(replays,"disrupted daily choices matched independent calendar replay");
const {reserveSweep}=require("../src/allocation_queue");
const setup={capacity:5,demand:4,surge:4,budget:2,lag:1,policy:"nearest",mode:"separate",
  outageDay:5,outage:2,staffLoss:1,delay:2,notice:"surprise"};
let scenarios=0;
for(const notice of ["planned","surprise"])for(const outage of [1,2,4])
for(const demand of [0,4,12])for(const limit of [0,1,3]){
 const opts={...setup,notice,outage,demand,limit};
 const sweep=reserveSweep(groups,opts);
 const allowed=[];
 for(const level of sweep.levels){
   let worst=0;
   for(const record of level.runs){
     const outageDay=record.outageDay,backup=level.backup;
     const plans=simulate(groups,{...opts,outageDay,backup});
     const start=outageDay-1;
     const active=d=>d>=start&&d<start+outage;
     const slots=d=>active(d)?backup:5-Number(d<10&&d%2===1);
     const replay=plan=>{
       const ends=[];
       let day=0,remaining=slots(0)-plan.days[0].served;
       for(let arrival=0;arrival<10;arrival++){
         for(let n=0;n<demand+(arrival===4?4:0);n++){
           while(day<arrival||remaining===0){
             day++;
             remaining=slots(day)-(plan.days[day]?.served??0);
             assert.ok(remaining>=0);
           }
           remaining--;
           ends.push(day);
         }
       }
       assert.deepEqual(ends,plan.jobs.map(j=>j.done));
       assert.equal(plan.waitDays,plan.days.reduce((s,d)=>s+d.pending,0));
       assert.equal(plan.backupUsed,ends.filter(active).length);
       assert.equal(plan.backupIdle,backup*outage-plan.backupUsed);
       for(const d of plan.days.filter(d=>active(d.day)))assert.equal(d.served,0);
       return ends;
     };
     const [baseline,,,adapt]=plans.map(replay);
     const violations=adapt.filter((d,i)=>d-baseline[i]>limit).length;
     assert.equal(record.breaches,violations);
     assert.equal(record.backupUsed,plans[3].backupUsed);
     if(notice==="planned")assert.equal(violations,0);
     worst=Math.max(worst,violations);
     scenarios++;
   }
   assert.equal(level.breaches,worst);
   if(!worst)allowed.push(level.backup);
 }
 assert.equal(sweep.minimum,allowed[0]??null);
}
assert.equal(reserveSweep(groups,setup).minimum,4);
assert.equal(reserveSweep(groups,{...setup,outage:0}).minimum,0);
for(const backup of [13,-1,1.2,null])assert.throws(()=>simulate(groups,{...setup,backup}),RangeError);
console.log(scenarios,"backup scenarios matched independent service calendars");
let degraded=0;
for(const notice of ["planned","surprise"])for(const activation of [0,1,4])
for(const staffCap of [0,3,12])for(const failureStart of [1,2,4])
for(const failureDays of [0,1,4])for(const outageDay of [1,5,10])
for(const backup of [0,4,12])for(const demand of [0,4,12]){
 const opts={...setup,notice,activation,staffCap,failureStart,failureDays,outageDay,backup,demand,outage:4};
 const plans=simulate(groups,opts);
 const operating=d=>{
   const index=d-outageDay+1;
   if(index<0||index>=4)return d<10&&d%2?4:5;
   if(index<activation||index+1>=failureStart&&index+1<failureStart+failureDays)return 0;
   return Math.min(staffCap,backup);
 };
 for(const plan of plans){
   let day=0,remaining=operating(0)-plan.days[0].served;
   for(const job of plan.jobs){
     while(day<job.arrival||remaining===0){
       day++;
       remaining=operating(day)-(plan.days[day]?.served??0);
       assert.ok(remaining>=0);
     }
     assert.equal(job.done,day);
     remaining--;
   }
   assert.equal(plan.ledger.length,4);
   let losses=0;
   for(const d of plan.ledger){
     assert.equal(d.available,operating(d.day));
     const lost=d.activationLoss+d.equipmentLoss+d.staffingLoss;
     assert.equal(lost+d.used+d.idle,backup);
     assert.ok(d.idle>=0);
     assert.equal(d.used,plan.jobs.filter(j=>j.done===d.day).length);
     if(d.starting)assert.equal(d.activationLoss,backup);
     if(d.broken&&d.starting)assert.equal(d.equipmentLoss,0);
     losses+=lost;
   }
   assert.equal(losses,plan.unavailable);
   assert.equal(plan.backupIdle+plan.backupUsed+losses,4*backup);
 }
 if(notice==="planned")assert.equal(plans[3].breaches,0);
 else{
   const expected=simulate(groups,{...setup,outage:0,demand})[3];
   for(let i=0;i<outageDay-1;i++)assert.equal(plans[3].days[i].served,expected.days[i].served);
 }
 degraded++;
}
for(const [settings,minimum] of [[{activation:1},null],[{staffCap:3},null],[{failureStart:2,failureDays:1},12]]){
 assert.equal(reserveSweep(groups,{...setup,...settings}).minimum,minimum);
}
for(const invalid of [{failureStart:0},{activation:-1},{staffCap:13},{failureDays:1.5}]){
 assert.throws(()=>simulate(groups,{...setup,...invalid}),RangeError);
}
console.log(degraded,"degraded backup schedules passed");
const {shareQueue}=require("../src/allocation_queue");
let sharedRuns=0;
for(const outageDay of [1,5,10])for(const outage of [0,2,4])for(const backup of [0,3,12]){
 const plans=simulate(groups,{...setup,outageDay,outage,backup});
 for(const plan of plans)for(const travel of [0,1,2,3,4])for(const partnerDemand of [0,4,8])
 for(const partnerSurge of [0,8])for(const transferCap of [0,2,8]){
   const options={partner:6,partnerDemand,partnerSurge,travel,transferCap};
   const r=shareQueue(plan,options);
   let own=0;
   const local=[],expectedPartner=[];
   for(let d=0;d<10;d++)for(let k=0;k<partnerDemand+(d===4?partnerSurge:0);k++){
     own=Math.max(own,d*6);
     expectedPartner.push(Math.floor(own++/6));
   }
   for(const d of r.calendar){
     assert.equal(d.own,expectedPartner.filter(v=>v===d.day).length);
     assert.ok(d.own+d.accepted<=6&&d.accepted>=0);
     assert.equal(d.accepted,r.transfers.filter(j=>j.done===d.day).length);
   }
   for(const d of plan.days){
     local.push(...r.jobs.filter(j=>j.arrival===d.day));
     const done=local.splice(0,d.available-d.served);
     for(const j of done)assert.ok(j.departure===undefined&&j.done===d.day);
     const departing=r.transfers.filter(j=>j.departure===d.day);
     assert.ok(departing.length<=transferCap);
     for(const j of departing){
       assert.ok(d.day>=outageDay-1&&d.day<outageDay-1+outage);
       assert.equal(j.done,d.day+travel);
       const pos=local.indexOf(j);
       assert.ok(pos>=0);
       const capacityByArrival=plan.days.slice(d.day+1,j.done+1).reduce((s,x)=>s+x.available,0);
       assert.equal(pos,capacityByArrival);
       local.splice(pos,1);
     }
   }
   assert.equal(local.length,0);
   assert.ok(r.jobs.every(j=>j.done<=plan.jobs[j.id].done&&j.done>=j.arrival));
   assert.equal(r.saved,r.jobs.reduce((s,j)=>s+plan.jobs[j.id].done-j.done,0));
   if(!transferCap||!outage)assert.equal(r.saved,0);
   sharedRuns++;
 }
}
for(const invalid of [{partner:0},{partnerDemand:-1},{travel:1.5},{transferCap:9}]){
 assert.throws(()=>shareQueue({},invalid),RangeError);
}
console.log(sharedRuns,"partner schedules matched local and partner service checks");
{
 let decisions=0;
 for(const staffing of ["nominal","recent"])for(const notice of ["planned","surprise"])
 for(const outageDay of [1,4,9])for(const backup of [0,3])for(const demand of [3,5,9])
 for(const staffLoss of [0,2,5])for(const limit of [0,1]){
   const settings={...setup,staffing,notice,backup,outageDay,demand,staffLoss,limit,delay:0};
   const plan=simulate(groups,settings)[3];
   let observed=5;
   const closed=i=>i>=outageDay-1&&i<outageDay+1;
   for(const d of plan.days.slice(0,10)){
     const today=d.day;
     if(today%2&&!closed(today)&&staffing==="recent")observed=d.available;
     const slots=i=>{
       if(i<=today)return plan.days[i].available;
       if(closed(i)&&(notice==="planned"||today>=outageDay-1))return backup;
       return i<10&&i%2?observed:5;
     };
     function finish(start,jobs,repeats){
       let i=start,room=slots(i)-repeats;
       return jobs.map(j=>{
         while(i<j.arrival||!room)room=slots(++i);
         room--;
         return i;
       });
     }
     const base=finish(0,plan.jobs,0);
     const outstanding=plan.jobs.slice(plan.days.slice(0,today).reduce((n,r)=>n+r.other,0));
     let best=0;
     if(!closed(today))for(let k=1;k<=Math.min(d.requested,d.available);k++){
       if(finish(today,outstanding,k).every((end,i)=>end<=base[outstanding[i].id]+limit))best=k;
     }
     assert.equal(d.served,best,JSON.stringify({settings,today,best}));
     decisions++;
   }
 }
 assert.throws(()=>simulate(groups,{...setup,staffing:"unknown"}),RangeError);
 console.log(decisions,"staffing forecasts matched independent deadline and admission replay");
}
{
 const base={...setup,outage:0,delay:0};
 for(const shiftLosses of [null,[],Array(5),[1,2,3,4,-1],[0,0,0,13,0],[1,1,1,1,0.5]])
   assert.throws(()=>simulate(groups,{...base,shiftLosses}),RangeError);
 const totals={};
 for(const staffing of ["announced","nominal","recent","mean"]){
   const score=totals[staffing]={runs:0,error:0,breaches:0,repeats:0};
   for(const outage of [0,3])for(let code=0;code<243;code++){
     const shiftLosses=Array.from({length:5},(_,i)=>[0,2,5][Math.floor(code/3**i)%3]);
     const opts={...base,staffing,shiftLosses,outage,outageDay:3,backup:2};
     const p=simulate(groups,opts)[3];
     const observed=[];
     for(const f of p.shiftForecasts){
       assert.ok(!outage||f.day!==3);
       const actual=5-shiftLosses[(f.day-1)/2];
       const predicted=staffing==="announced"?actual:!observed.length||staffing==="nominal"?5:
         staffing==="recent"?observed.at(-1):Math.round(observed.reduce((a,b)=>a+b)/observed.length);
       assert.deepEqual(f,{day:f.day,actual,predicted,error:Math.abs(actual-predicted)});
       observed.push(actual);
       score.error+=f.error;
     }
     assert.equal(observed.length,outage?4:5);
     if(staffing!=="announced"){
       const index=code%5;
       const other=shiftLosses.slice();
       other[index]=other[index]?0:5;
       const altered=simulate(groups,{...opts,shiftLosses:other})[3];
       const prefix=r=>r.days.slice(0,2*index+1).map(d=>[d.served,d.pending,d.reason]);
       assert.deepEqual(prefix(p),prefix(altered));
     }
     score.runs++;score.breaches+=p.breaches;score.repeats+=p.used;
   }
 }
 console.table(totals);
}
{
 const results=[];
 for(const outage of [0,3])for(const notice of ["planned","surprise"]){
   const prefixes=new Map();
   let breaches=0,repeats=0,checked=0;
   for(let code=0;code<243;code++){
     const shiftLosses=Array.from({length:5},(_,i)=>[0,2,5][Math.floor(code/3**i)%3]);
     const opts={...setup,shiftLosses,staffing:"robust",outageDay:3,outage,backup:2,notice,delay:0};
     const [base,,,p]=simulate(groups,opts);
     breaches+=p.breaches;repeats+=p.used;
     if(notice==="planned"||!outage)assert.equal(p.breaches,0);
     for(const d of p.days.slice(0,10)){
       const prefix=p.days.slice(0,d.day+1).map(t=>t.available).join(",");
       const decision=JSON.stringify([d.served,d.assessment]);
       if(prefixes.has(prefix))assert.equal(decision,prefixes.get(prefix));
       prefixes.set(prefix,decision);
       if(!d.assessment||outage)continue;
       // Across the 243 full paths, collect the exact repeat allowance
       // for each observed prefix by replaying every possible count.
       let best=-1;
       const jobs=p.jobs.filter(j=>j.done>=d.day);
       for(let k=0;k<=d.available;k++){
         let day=d.day,free=d.available-k,ok=true;
         for(const j of jobs){
           while(day<j.arrival||!free)free=p.days[++day]?.available??5;
           free--;
           if(day>base.jobs[j.id].done+1)ok=false;
         }
         if(ok)best=k;
       }
       const key="counts"+prefix;
       if(!prefixes.has(key))prefixes.set(key,{d,counts:Array(d.available+1).fill(0)});
       prefixes.get(key).counts[Math.max(best,0)]++;
     }
   }
   for(const [key,value] of prefixes)if(key.startsWith("counts")){
     const {d,counts}=value;
     assert.deepEqual(d.assessment.counts,counts);
     assert.equal(d.served,Math.min(d.requested,counts.findIndex(n=>n>0)));
     checked++;
   }
   results.push({outage,notice,breaches,repeats,checked});
 }
 console.table(results);
}
{
 const shock={...setup,staffing:"robust",outageDay:2,outage:3,staffLoss:0,delay:0,limit:2};
 assert.equal(simulate(groups,shock)[3].breaches,1);
 assert.equal(simulate(groups,{...shock,notice:"planned"})[3].breaches,0);
}
{
 const shock={...setup,staffing:"joint",outageDay:2,outage:3,staffLoss:0,delay:0,limit:2};
 const p=simulate(groups,shock)[3];
 assert.equal(p.days[0].served,1);
 assert.equal(p.used,8);
 assert.equal(p.breaches,0);
 assert.equal(simulate(groups,{...shock,backup:1})[3].days[0].served,2);
 let checked=0;
 for(const backup of [0,3])for(const outage of [1,3,4]){
   const opts={...shock,backup,outage,activation:1,failureStart:3,failureDays:1,staffCap:2};
   const counts=Array(6).fill(0);
   // Enumerate physical calendars and replay all first-day repeat counts.
   for(let start=1;start<=10;start++){
     const down=i=>start<10&&i>=start&&i<start+outage;
     const shifts=[1,3,5,7,9].filter(i=>!down(i));
     for(let code=0;code<3**shifts.length;code++){
       const slots=Array(14).fill(5);
       for(let d=0;d<14;d++)if(down(d))slots[d]=[0,2].includes(d-start)?0:Math.min(backup,2);
       shifts.forEach((d,i)=>slots[d]=[0,3,5][Math.floor(code/3**i)%3]);
       function finish(k){
         const done=[];
         let pending=0;
         for(let d=0;d<10||pending;d++){
           if(d<10)pending+=d===4?8:4;
           const served=Math.min(pending,(slots[d]??5)-(d===0?k:0));
           pending-=served;
           for(let i=0;i<served;i++)done.push(d);
         }
         return done;
       }
       const baseline=finish(0);
       let k=5;
       while(k&&!finish(k).every((d,i)=>d<=baseline[i]+2))k--;
       counts[k]++;checked++;
     }
   }
   for(let outageDay=2;outageDay<=10;outageDay++){
     const r=simulate(groups,{...opts,outageDay})[3];
     assert.deepEqual(r.days[0].assessment.counts,counts);
     assert.equal(r.breaches,0);
   }
 }
 console.log(checked,"joint staffing and closure calendars matched first-day replay");
}
{
 const totals=[];
 for(const staffing of ["robust","joint"])for(const backup of [0,1]){
   let breaches=0,repeats=0,runs=0;
   for(let code=0;code<243;code++){
     const shiftLosses=Array.from({length:5},(_,i)=>[0,2,5][Math.floor(code/3**i)%3]);
     let previous;
     for(let outageDay=2;outageDay<=10;outageDay++){
       const p=simulate(groups,{...setup,staffing,backup,outage:3,outageDay,shiftLosses,limit:2,delay:0})[3];
       if(previous){
         const prefix=r=>r.days.slice(0,outageDay-2).map(d=>[d.served,d.assessment]);
         assert.deepEqual(prefix(p),prefix(previous));
       }
       previous=p;
       if(staffing==="joint")assert.equal(p.breaches,0);
       runs++;breaches+=p.breaches;repeats+=p.used;
     }
   }
   totals.push({staffing,backup,runs,breaches,repeats});
 }
 console.table(totals);
}
{
 const {recoverySweep}=require("../src/allocation_queue");
 let checks=0;
 for(const activation of [0,1])for(const backup of [0,2])for(const outageDay of [1,3,7,10]){
   const opts={...setup,outageDay,backup,activation,delay:0,limit:2,shiftLosses:[0,2,5,0,2]};
   const runs=recoverySweep(groups,opts);
   const none=simulate(groups,{...opts,staffing:"recovery",outage:0})[3];
   assert.equal(runs.length,8);
   for(const {plan,outage,backupOffline} of runs){
     assert.equal(plan.breaches,0);
     assert.equal(plan.ledger.length,outage);
     for(const d of plan.ledger){
       assert.equal(d.available,backupOffline||d.starting?0:backup);
       assert.equal(d.available+d.activationLoss+d.equipmentLoss+d.staffingLoss,backup);
       assert.equal(plan.days[d.day].served,0);
       assert.equal(plan.days[d.day].assessment,undefined);
     }
     for(const d of plan.days.slice(0,outageDay-1)){
       assert.deepEqual(d.assessment,none.days[d.day].assessment);
       assert.equal(d.served,none.days[d.day].served);
     }
     assert.equal(plan.used,plan.cases.filter(c=>c.booked).length);
     checks++;
   }
   if(outageDay===1)continue;
   const first=settings=>simulate(groups,{...opts,...settings,staffing:"joint"})[3].days[0].assessment.counts;
   const noClosure=first({outage:0}),counts=noClosure.slice();
   for(let outage=1;outage<=4;outage++){
     for(const capacity of backup&&outage>activation?[backup,0]:[0]){
       const path=first({outage,backup:capacity});
       path.forEach((n,i)=>counts[i]+=n-noClosure[i]);
     }
   }
   assert.deepEqual(runs[0].plan.days[0].assessment.counts,counts);
 }
 console.log(checks,"recovery paths matched backup accounting and no-closure prefixes");
}
