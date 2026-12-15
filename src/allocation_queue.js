"use strict";
const {allocate}=require("./allocation_capacity");
const {screen}=require("./allocation_abstain");

// One batch per day. The synthetic repeat is a same-visit observation.
// Charge the slot that day, then release the result after the selected lag.
function simulate(groups,settings){
 const {capacity,demand,surge,budget,lag,mode,policy,limit=1,staffLoss=0,outageDay=5,outage=0,delayDay=4,delay=0,notice='planned',backup=0,activation=0,staffCap=12,failureStart=1,failureDays=0}=settings;
 for(const [v,min,max] of [[capacity,1,12],[demand,0,12],[surge,0,24],[budget,0,8],[lag,0,3],[limit,0,5],[staffLoss,0,12],[outageDay,1,10],[outage,0,4],[delayDay,1,10],[delay,0,3],[backup,0,12],[activation,0,4],[staffCap,0,12],[failureStart,1,4],[failureDays,0,4]])
   if(!Number.isInteger(v)||v<min||v>max)throw RangeError("Invalid queue setting");
 if(!["planned","surprise"].includes(notice)||groups.length!==10||!["separate","shared"].includes(mode)||!["nearest","order"].includes(policy))
   throw RangeError("Invalid schedule");
 const staffing=settings.staffing??"announced";
 if(!["announced","nominal","recent","mean","robust","joint","recovery"].includes(staffing))throw RangeError("Invalid staffing forecast");
 const losses=settings.shiftLosses===undefined?Array(5).fill(staffLoss):settings.shiftLosses;
 if(!Array.isArray(losses)||losses.length!==5||![...losses].every(x=>Number.isInteger(x)&&x>=0&&x<=12))
   throw RangeError("Expected five even-shift losses from 0 to 12");
 const closed=d=>d>=outageDay-1&&d<outageDay-1+outage;
 // Attribute each unavailable slot once. Activation and repair run concurrently.
 const profile=Array.from({length:4},(_,i)=>{
   const starting=i<activation;
   const broken=i>=failureStart-1&&i<failureStart-1+failureDays;
   const available=starting||broken?0:Math.min(backup,staffCap);
   return {day:outageDay-1+i,available,starting,broken,
     activationLoss:starting?backup:0,equipmentLoss:broken&&!starting?backup:0,
     staffingLoss:starting||broken?0:backup-available};
 });
 const reserve=profile.slice(0,outage).map(r=>settings.backupOffline===true?
   {...r,broken:true,available:0,equipmentLoss:backup-r.activationLoss,staffingLoss:0}:r);
 const slots=(d,known=true)=>{
   if(known&&closed(d))return reserve[d-outageDay+1].available;
   return d<10&&d%2===1?Math.max(0,capacity-losses[(d-1)/2]):capacity;
 };
 function estimate(today,target,informed){
   if(staffing==="announced"||target<=today||target>=10||target%2===0||(informed&&closed(target)))
     return slots(target,informed);
   const seen=[];
   for(let i=1;i<=today;i+=2)if(!closed(i))seen.push(slots(i));
   if(!seen.length||staffing==="nominal")return capacity;
   if(staffing==="recent")return seen.at(-1);
   return Math.round(seen.reduce((sum,n)=>sum+n,0)/seen.length);
 }
 // Only arrival dates enter the counterfactual queue. Recompute the
 // no-repeat deadlines separately for every remaining staffing calendar.
 function scenarioRoom(today,informed,completed){
   const starts=[informed&&outage?outageDay-1:null];
   if(staffing==="joint"&&!informed&&outage)
     for(let start=today+1;start<10;start++)starts.push(start);
   const branches=starts.map(start=>branchRoom(today,start,completed));
   if(staffing==="recovery"&&!informed){
     for(let start=today+1;start<10;start++)for(let length=1;length<=4;length++){
       const pattern=profile.slice(0,length);
       branches.push(branchRoom(today,start,completed,pattern));
       if(pattern.some(r=>r.available))
         branches.push(branchRoom(today,start,completed,pattern.map(()=>({available:0}))));
     }
   }
   if(branches.length===1)return branches[0];
   const counts=branches[0].counts.map((_,i)=>branches.reduce((sum,b)=>sum+b.counts[i],0));
   return {counts,minimum:Math.min(...branches.map(b=>b.minimum)),
     scenarios:branches.reduce((sum,b)=>sum+b.scenarios,0),
     infeasible:branches.reduce((sum,b)=>sum+b.infeasible,0)};
 }
 function branchRoom(today,start,completed,pattern=reserve){
   const down=d=>start!==null&&d>=start&&d<start+pattern.length;
   const future=[1,3,5,7,9].filter(d=>d>today&&!down(d));
   const choices=[...new Set([capacity,Math.max(0,capacity-2),0])];
   const counts=Array(slots(today)+1).fill(0);
   let minimum=slots(today),infeasible=0;
   // Move the backup schedule with the hypothetical closure, including
   // any days after the ten-day arrival window.
   const calendar=Array.from({length:10+pattern.length},(_,d)=>
     down(d)?pattern[d-start].available:future.includes(d)?0:slots(d,false));
   const service=d=>calendar[d]??capacity;
   const scenarios=choices.length**future.length;
   for(let code=0;code<scenarios;code++){
     let value=code;
     for(const d of future){
       calendar[d]=choices[value%choices.length];
       value=Math.floor(value/choices.length);
     }
     let day=0,left=service(0),through=today-1,total=0,room=slots(today);
     for(let i=0;i<baseline.jobs.length;i++){
       while(day<baseline.jobs[i].arrival||!left)left=service(++day);
       left--;
       if(i<completed)continue;
       while(through<day+limit)total+=service(++through);
       room=Math.min(room,total-(i-completed)-1);
     }
     if(room<0)infeasible++;
     counts[Math.max(0,room)]++;
     minimum=Math.min(minimum,room);
   }
   return {scenarios,counts,minimum,infeasible};
 }
 const turnaround=d=>lag+(d===delayDay-1?delay:0);
 function run(priority,known=true,calendar=slots){
   const queue=[],jobs=[],days=[],cases=[];
   for(let day=0;day<groups.length||queue.length;day++){
     const rows=groups[day]?.rows;
     const available=calendar(day,known);
     const actualLag=turnaround(day);
     const expectedLag=notice==="planned"?actualLag:lag;
     const arrivals=rows?demand+(day===4?surge:0):0;
     for(let i=0;i<arrivals;i++){
       const job={arrival:day,id:jobs.length};
       jobs.push(job);
       queue.push(job);
     }
     const requests=rows&&priority!=="none"?allocate(rows,budget,policy):[];
     let room=priority==="spare"?Math.max(0,available-queue.length):available;
     let reason="—",assessment;
     if(priority==="adaptive"&&requests.length&&!(staffing==="recovery"&&closed(day))){
       if(expectedLag>1){
         room=0;
         reason="Late report";
       }else{
         // Before a surprise closure use the no-closure schedule for
         // both the reference deadlines and projected service slots.
         const informed=notice==="planned"||(day>=outageDay-1&&(staffing!=="recovery"||outage>0));
         if(["robust","joint","recovery"].includes(staffing)){
           assessment=scenarioRoom(day,informed,jobs.length-queue.length);
           room=assessment.minimum;
         }else{
           // Reconstruct both the no-repeat deadlines and free capacity from
           // the same information. Closure backup is never a normal shift sample.
           const forecast=d=>estimate(day,d,informed);
           const reference=staffing==="announced"?(informed?baseline:expected):run("none",informed,forecast);
           let through=day-1,total=0;
           // Include scheduled arrivals. A backlog carried into a closure
           // can displace a job that has not entered the queue yet.
           const outstanding=reference.jobs.slice(jobs.length-queue.length);
           for(const [j,job] of outstanding.entries()){
             const deadline=job.done+limit;
             while(through<deadline)total+=forecast(++through);
             room=Math.min(room,total-j-1);
           }
         }
         if(room<0){
           room=0;
           reason="Wait limit already infeasible";
         }else if(room<requests.length)reason=room===available?"Daily capacity":"Wait limit";
       }
     }
     if(known&&closed(day)){
       room=0;
       if(requests.length)reason="Primary scanner closed";
     }
     if(requests.length>room&&reason==="—")reason=priority==="spare"?"Other requests":"Daily capacity";
     const served=requests.slice(0,room);
     const other=queue.splice(0,available-served.length);
     for(const job of other)job.done=day;
     const timely=actualLag<=1;
     if(rows)rows.forEach((r,slot)=>{
       const prior=screen(r.predicted,r.observed).status==="UNKNOWN";
       const booked=served.includes(slot);
       const repeat=booked&&timely?screen(r[mode],r.observed).status==="UNKNOWN":false;
       const failed=r.hits<820;
       cases.push({day,slot,name:r.name,prior,booked,release:booked?day+actualLag:null,
         extra:repeat,failed,miss:failed&&!prior&&!repeat,alarm:!failed&&(prior||repeat)});
     });
     days.push({day,available,actualLag,expectedLag,arrivals,requested:requests.length,served:served.length,other:other.length,
       pending:queue.length,returned:0,reason,...(assessment?{assessment}:{})});
   }
   for(const c of cases)if(c.booked){
     while(days.length<=c.release)days.push({day:days.length,available:calendar(days.length,known),actualLag:turnaround(days.length),expectedLag:null,arrivals:0,requested:0,served:0,other:0,pending:0,returned:0,reason:"—"});
     days[c.release].returned++;
   }
   return {priority,days,jobs,cases,used:cases.filter(c=>c.booked).length,
     late:cases.filter(c=>c.booked&&c.release>c.day+1).length,
     misses:cases.filter(c=>c.miss).length,alarms:cases.filter(c=>c.alarm).length};
 }
 const baseline=run("none");
 const expected=notice==="surprise"&&outage?run("none",false):baseline;
 const plans=[baseline,run("spare"),run("reserved"),run("adaptive")];
 // Score the day-before prediction only after admission decisions are final.
 plans[3].shiftForecasts=["robust","joint","recovery"].includes(staffing)?[]:[1,3,5,7,9].filter(d=>!closed(d)).map(day=>{
   const predicted=estimate(day-1,day,false),actual=slots(day);
   return {day,predicted,actual,error:Math.abs(actual-predicted)};
 });
 return plans.map(r=>{
   const delays=r.jobs.map((j,i)=>j.done-baseline.jobs[i].done);
   const ledger=reserve.map(entry=>{
     const used=r.days[entry.day]?.other??0;
     return {...entry,used,idle:entry.available-used};
   });
   const sum=key=>ledger.reduce((n,e)=>n+e[key],0);
   const backupUsed=sum("used"),backupIdle=sum("idle"),unavailable=backup*outage-sum("available");
   const waitDays=r.jobs.reduce((sum,j)=>sum+j.done-j.arrival,0);
   return {...r,backupUsed,backupIdle,unavailable,ledger,waitDays,breaches:delays.filter(x=>x>limit).length,delayed:delays.filter(x=>x>0).length,extraDays:delays.reduce((s,x)=>s+x,0),
     maxDelay:Math.max(0,...delays),caught:baseline.misses-r.misses,added:r.alarms-baseline.alarms};
 });
}
// Compare a fixed daily backup commitment across possible closure starts.
// No scenario scores or future starts enter the admission rule.
function reserveSweep(groups,settings){
 const starts=settings.outage?Array.from({length:10},(_,i)=>i+1):[settings.outageDay??5];
 const levels=Array.from({length:settings.outage?13:1},(_,backup)=>{
   const runs=starts.map(outageDay=>{
     const plan=simulate(groups,{...settings,outageDay,backup})[3];
     const {backupUsed,backupIdle,unavailable,breaches,maxDelay,waitDays,misses,late}=plan;
     return {outageDay,backupUsed,backupIdle,unavailable,breaches,maxDelay,waitDays,misses,late};
   });
   const worst=key=>Math.max(...runs.map(r=>r[key]));
   return {backup,runs,breaches:worst("breaches"),maxDelay:worst("maxDelay"),
     idle:worst("backupIdle"),unavailable:worst("unavailable"),waitDays:worst("waitDays"),misses:worst("misses"),late:worst("late"),
     failedStarts:runs.filter(r=>r.breaches).map(r=>r.outageDay)};
 });
 const feasible=levels.filter(r=>!r.breaches);
 return {levels,minimum:feasible.length?feasible[0].backup:null};
}
// Replay other requests with the selected local repeat bookings fixed.
// Protect all scheduled partner demand before offering same-day reservations.
function shareQueue(plan,settings){
 const {partner=6,partnerDemand=4,partnerSurge=0,travel=1,transferCap=2}=settings;
 for(const [v,min,max] of [[partner,1,12],[partnerDemand,0,12],[partnerSurge,0,24],[travel,0,4],[transferCap,0,8]])
   if(!Number.isInteger(v)||v<min||v>max)throw RangeError("Invalid sharing inputs");
 const calendar=[];
 let backlog=0;
 for(let d=0;d<Math.max(10,plan.days.length+travel)||backlog;d++){
   const arrivals=d<10?partnerDemand+(d===4?partnerSurge:0):0;
   backlog+=arrivals;
   const own=Math.min(partner,backlog);
   backlog-=own;
   calendar.push({day:d,arrivals,own,backlog,accepted:0});
 }
 const closure=new Set(plan.ledger.map(entry=>entry.day));
 const waiting=[],jobs=plan.jobs.map(({id,arrival})=>({id,arrival}));
 let next=0;
 for(const d of plan.days){
   while(next<jobs.length&&jobs[next].arrival===d.day)waiting.push(jobs[next++]);
   for(const job of waiting.splice(0,d.available-d.served))job.done=d.day;
   if(!closure.has(d.day)||!waiting.length)continue;
   const target=calendar[d.day+travel];
   const room=Math.min(transferCap,partner-target.own-target.accepted);
   // Compare to the earliest local finish assuming no later repeats.
   // Capacity after a closure starts is known. Future bookings are hidden.
   let local=d.day,slots=0,sent=0;
   for(let i=0;i<waiting.length&&sent<room;){
     while(slots===0){
       local++;
       const future=plan.days[local];
       if(!future)throw Error("Incomplete service calendar");
       slots=future.available;
     }
     if(local<=target.day){
       slots--;
       i++;
       continue;
     }
     const [job]=waiting.splice(i,1);
     Object.assign(job,{departure:d.day,done:target.day,earliestLocal:local});
     target.accepted++;
     sent++;
   }
 }
 if(waiting.length||next!==jobs.length)throw Error("Unserved local requests");
 const transfers=jobs.filter(j=>j.departure!==undefined);
 const waitDays=jobs.reduce((s,j)=>s+j.done-j.arrival,0);
 return {jobs,transfers,calendar,waitDays,saved:plan.waitDays-waitDays,
   earlier:jobs.filter(j=>j.done<plan.jobs[j.id].done).length};
}
// Hold first closure day fixed for scoring only. Every replay shares the
// same pre-closure information, including the nominal backup commitment.
function recoverySweep(groups,settings){
 const runs=[];
 for(const outage of [1,2,3,4])for(const backupOffline of [false,true]){
   const plan=simulate(groups,{...settings,notice:"surprise",staffing:"recovery",outage,backupOffline})[3];
   const prefix=plan.days.slice(0,(settings.outageDay??5)-1).map(d=>[d.served,d.assessment]);
   if(runs.length&&JSON.stringify(prefix)!==JSON.stringify(runs[0].prefix))
     throw Error("Recovery outcomes changed an earlier booking");
   runs.push({outage,backupOffline,prefix,plan});
 }
 return runs;
}
module.exports={recoverySweep,simulate,allocate,screen,reserveSweep,shareQueue};
