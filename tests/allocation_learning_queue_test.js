"use strict";
const assert=require("node:assert/strict");
const {chargeLearning,learnAfterRelease,scoreLearning}=require("../src/allocation_learning_queue");
const {simulate}=require("../src/allocation_queue");
const groups=require("../fixtures/allocation_capacity.json").groups.filter(g=>g.shift===5);
const settings={capacity:5,demand:5,surge:4,budget:2,lag:2,mode:"separate",policy:"nearest"};
let checked=0;
for(const capacity of [1,5,12])for(const demand of [0,4,12])for(const outage of [0,2,4])
for(const p of simulate(groups,{...settings,capacity,demand,lag:1,outage,backup:3,staffLoss:2,delay:3}))
for(const rule of ["priority","spare"])for(const every of [0,8,4,1]){
 const a=chargeLearning(p,capacity,every,rule);
 if(!every||rule==="spare")assert.deepEqual(a.done,p.jobs.map(j=>j.done));
 let backlog=0,completed=0;
 for(const d of a.days){
   const day=p.days[d.day],slots=(day?.available??capacity)-(day?.served??0);
   backlog+=day?.arrivals??0;
   const available=rule==="priority"?slots:Math.max(0,slots-backlog);
   const wanted=every&&d.day<10?Math.floor((d.day+1)*12/every)-Math.floor(d.day*12/every):0;
   const used=p.ledger.some(e=>e.day===d.day)?0:Math.min(wanted,available);
   assert.equal(d.used,used);
   assert.equal(d.other,Math.min(backlog,slots-used));
   assert.equal(d.other+d.free+used,slots);
   for(let j=0;j<d.other;j++)assert.equal(a.done[completed++],d.day);
   backlog-=d.other;
   assert.equal(d.pending,backlog);
 }
 assert.equal(backlog,0);
 assert.equal(a.added,a.days.reduce((s,d)=>s+d.pending,0)-p.waitDays);
 checked++;
}
console.log(checked,"queue replays matched slot and waiting-day accounting");
const html=require("node:fs").readFileSync("pages/allocation_queue.html","utf8");
const data=JSON.parse(html.split("const learning=").at(-1).split(";")[0]);
const adaptive=JSON.parse(html.split("const adaptiveScores=").at(-1).split(";")[0]);
for(const b of adaptive){
 const fits=data.map(row=>row.find(f=>f.shift===b.shift&&f.factor===b.factor));
 const p=simulate(groups,{...settings,capacity:12,lag:0})[0];
 const a=chargeLearning(p,12,b.every,"priority");
 const r=learnAfterRelease(fits,a.bookings);
 const s=scoreLearning(r,fits.map(f=>f.errors));
 assert.equal(s.covered,b.covered);
 assert.ok(Math.abs(s.interval-b.interval)<1e-7);
}
const fits=data.map(row=>row.find(f=>f.shift===0&&f.factor===2));
const plan=simulate(groups,settings)[3];
for(const every of [8,4,1]){
 const a=chargeLearning(plan,5,every,"priority");
 const r=learnAfterRelease(fits,a.bookings);
 const s=scoreLearning(r,fits.map(f=>f.errors));
 for(const [i,v] of r.entries())assert.equal(v.prior,a.bookings.filter(b=>b.index<i&&b.release<=Math.floor(i/12)).length);
 console.log([every,a.bookings.length,r.at(-1).prior,a.delayed,a.added,s.covered,(s.interval/360).toFixed(2)]);
}
const guarded=fits.map((f,i)=>new Proxy(f,{get(t,k){
 if(k==="errors"||k==="pair"&&i!==0)throw Error("Access to hidden data");
 return t[k];
}}));
const result=learnAfterRelease(guarded,[{day:0,index:0,release:3},{day:9,index:119,release:12}]);
assert.equal(result[35].prior,0);
assert.equal(result[36].prior,1);
assert.equal(result[119].prior,1);
{
 let tested=0,preexisting=0;
 for(const capacity of [1,5,12])for(const demand of [0,4,12])
 for(const outageDay of [3,10])for(const limit of [0,1,3])for(const lag of [0,2]){
   const plans=simulate(groups,{...settings,capacity,demand,lag,limit,outageDay,outage:4,backup:2,staffLoss:2,delay:3});
   for(const p of plans)for(const every of [1,4,8]){
     const result=chargeLearning(p,capacity,every,"bounded",plans[0],limit);
     const deadline=p.jobs.map((j,i)=>Math.max(j.done,plans[0].jobs[i].done+limit));
     const used=[];
     // Independently drain from day zero for every possible count today.
     function drain(){
       const dates=[];
       let backlog=0;
       for(let i=0;i<10||backlog;i++){
         const d=p.days[i];
         backlog+=d?.arrivals??0;
         const open=(i>=outageDay-1&&i<outageDay+3?2:(d?.available??capacity))-(d?.served??0)-(used[i]??0);
         const jobs=Math.min(backlog,open);
         for(let k=0;k<jobs;k++)dates.push(i);
         backlog-=jobs;
       }
       return dates;
     }
     for(const d of p.days.slice(0,10)){
       const i=d.day;
       let max=0;
       if(!p.ledger.some(e=>e.day===i)&&i+d.actualLag<10){
         for(let k=i*12;k<Math.min(119,(i+1)*12);k++)if((k+1)%every===0)max++;
       }
       let best=-1;
       for(let n=0;n<=Math.min(max,d.available-d.served);n++){
         used[i]=n;
         if(drain().every((end,j)=>end<=deadline[j]))best=n;
       }
       assert.equal(result.days[i].used,best);
       used[i]=best;
     }
     assert.deepEqual(result.done,drain());
     assert.equal(result.done.filter((d,i)=>d>plans[0].jobs[i].done+limit).length,p.breaches);
     if(p.breaches)preexisting++;
     tested++;
   }
 }
 assert.ok(preexisting>0);
 assert.throws(()=>chargeLearning(plan,5,8,"bounded",null,1),RangeError);
 assert.throws(()=>chargeLearning(plan,5,8,"bounded",plan,-1),RangeError);
 console.log({tested,preexisting});
}
{
 const {dailyAllowance}=require("../src/allocation_learning_queue");
 let prefixes=0,active=0;
 for(const capacity of [3,5,9])for(const demand of [2,5,9])for(const every of [1,4,8])
 for(const limit of [0,1,3])for(const start of [2,3,5,8]){
   const options={...settings,capacity,demand,lag:1,notice:"surprise",limit,outageDay:start};
   const a=simulate(groups,options)[2];
   const b=simulate(groups,{...options,outage:3,delayDay:start,delay:3,
     surge:start<=5?18:4,shiftLosses:[2,4,6,8,10].map(d=>d<start?0:capacity)})[2];
   const run=p=>chargeLearning(p,capacity,every,"online",null,limit);
   const x=run(a),y=run(b);
   assert.deepEqual(x.days.slice(0,start-1),y.days.slice(0,start-1));
   assert.deepEqual(x.bookings.filter(v=>v.day<start-1),y.bookings.filter(v=>v.day<start-1));
   if(x.bookings.some(v=>v.day<start-1))active++;
   prefixes++;
 }
 assert.ok(active);
 // Expected release timing alone should govern bookings even if a
 // surprise late report cannot contribute to any later case.
 const a=simulate(groups,{...settings,demand:0,surge:0,lag:0,notice:"surprise"})[0];
 const b=simulate(groups,{...settings,demand:0,surge:0,lag:0,notice:"surprise",delayDay:10,delay:3})[0];
 const base=chargeLearning(a,5,4,"online",null,1);
 const delayed=chargeLearning(b,5,4,"online",null,1);
 assert.deepEqual(base.days,delayed.days);
 assert.ok(delayed.bookings.some(b=>b.release>9));
 assert.ok(learnAfterRelease(fits,base.bookings).at(-1).prior>learnAfterRelease(fits,delayed.bookings).at(-1).prior);
 assert.throws(()=>dailyAllowance([],5,1),RangeError);
 const shock=simulate(groups,{...settings,outageDay:3,outage:3,notice:"surprise"});
 const r=chargeLearning(shock[3],5,8,"online",null,1);
 assert.equal(r.done.filter((d,i)=>d>shock[0].jobs[i].done+1).length,2);
 console.log({prefixes,active});
}
{
 const {dailyAllowance}=require("../src/allocation_learning_queue");
 let tested=0;
 for(const capacity of [2,5,12])for(const limit of [0,1,3])for(let today=0;today<10;today++){
   const history=Array.from({length:today+1},(_,day)=>({
     available:capacity,arrivals:day%3+capacity-1,served:day%2,used:day<today&&day%3===0?1:0
   }));
   const a=dailyAllowance(history,capacity,limit);
   const average=key=>Math.round(history.reduce((s,d)=>s+d[key],0)/history.length);
   const expected=[];
   for(const extra of [0,4])for(const half of [false,true]){
     const calendar=history.slice();
     while(calendar.length<10){
       const next=calendar.length===today+1;
       const available=half&&next?Math.floor(capacity/2):capacity;
       calendar.push({available,served:Math.min(available,average("served")),used:0,arrivals:average("arrivals")+(next?extra:0)});
     }
     const arrivals=calendar.flatMap((d,i)=>Array(d.arrivals).fill(i));
     function dates(repeats,learn){
       const slots=calendar.flatMap((d,i)=>Array(d.available-(repeats?d.served:0)-(learn===null?0:i===today?learn:d.used)).fill(i));
       let cursor=0;
       return arrivals.map(day=>{
         while(cursor<slots.length&&slots[cursor]<day)cursor++;
         const n=cursor++;
         return slots[n]??10+Math.floor((n-slots.length)/capacity);
       });
     }
     const ref=dates(false,null),fixed=dates(true,null);
     let best=0;
     for(let k=1;k<=capacity-history[today].served;k++)
       if(dates(true,k).every((d,i)=>d<today||d<=Math.max(ref[i]+limit,fixed[i])))best=k;
     expected.push(best);tested++;
   }
   assert.deepEqual(a.branches,expected);
   assert.equal(a.room,Math.min(...expected));
 }
 console.log(tested,"daily forecast branches matched independent service-slot enumeration");
}
{
 const {dailyAllowance}=require("../src/allocation_learning_queue");
 const scores={online:[0,0,0],recovery:[0,0,0]};
 let checked=0;
 for(const demand of [2,5,8])for(const limit of [1,2])for(const backup of [0,2]){
   const opts={...settings,demand,notice:"surprise",backup,limit};
   const prefix=chargeLearning(simulate(groups,opts)[3],5,8,"recovery",null,limit,4,backup);
   for(let outageDay=2;outageDay<=10;outageDay++)for(const outage of [1,2,3,4]){
     const plans=simulate(groups,{...opts,outageDay,outage});
     for(const rule of ["online","recovery"]){
       const a=chargeLearning(plans[3],5,8,rule,null,limit,4,backup);
       const breaches=a.done.filter((day,i)=>day>plans[0].jobs[i].done+limit).length;
       scores[rule][0]+=a.bookings.length;
       scores[rule][1]+=a.added;
       scores[rule][2]+=breaches;
       if(rule==="recovery"){
         assert.deepEqual(a.days.slice(0,outageDay-1),prefix.days.slice(0,outageDay-1));
         assert.ok(a.bookings.every(b=>b.day<outageDay-1||b.day>=outageDay-1+outage));
         if(demand===5&&limit===1&&!backup&&outageDay===3&&outage===3){
           assert.equal(breaches,0);
           assert.equal(a.added,17);
           assert.equal(a.bookings.length,2);
         }
       }
     }
     checked++;
   }
 }
 console.log({checked,scores});
 assert.throws(()=>dailyAllowance([{arrivals:1,available:1,served:0,used:0}],1,1,5));
 // Independently expand closure calendars as ordered service slots.
 let cases=0;
 for(const today of [0,4,8])for(const capacity of [3,5])for(const backup of [0,2])for(const limit of [1,2]){
   const history=Array.from({length:today+1},()=>({arrivals:4,available:capacity,served:1,used:0}));
   const result=dailyAllowance(history,capacity,limit,4,backup);
   const worst=[];
   for(let length=1;length<=4;length++){
     let min=capacity-1;
     for(let start=today+1;start<10;start++)for(const slots of backup?[0,backup]:[0])
     for(const extra of [0,4])for(const half of [false,true]){
       const arrivals=Array.from({length:10},(_,d)=>Array(4+(d===today+1?extra:0)).fill(d)).flat();
       function dates(n){
         const calendar=[];
         for(let d=0;d<14;d++){
           const closed=d>=start&&d<start+length;
           const open=closed?slots:half&&d===today+1?Math.floor(capacity/2):capacity;
           const held=n<0||closed||d>=10?0:1+(d===today?n:0);
           calendar.push(...Array(open-held).fill(d));
         }
         let next=0;
         return arrivals.map(d=>{
           while(calendar[next]<d)next++;
           const pos=next++;
           return calendar[pos]??14+Math.floor((pos-calendar.length)/capacity);
         });
       }
       const base=dates(-1),fixed=dates(0);
       let ok=0;
       for(let n=1;n<capacity;n++)if(dates(n).every((v,i)=>v<=Math.max(fixed[i],base[i]+limit)))ok=n;
       min=Math.min(min,ok);cases++;
     }
     worst.push(min);
   }
   assert.deepEqual(result.durations,worst);
 }
 console.log(cases,"closure forecasts independently enumerated");
}
{
 const {repeatDisruption,fillIdle,balanceSamples}=require("../src/allocation_learning_queue");
 const selection=[1,2].map(factor=>({factor,cases:data.map(row=>row.find(f=>f.shift===0&&f.factor===factor)),
   covered:[0,0],score:[0,0],wins:0,losses:0}));
 const templates=fits.map(f=>f.template);
 assert.deepEqual(templates,Array.from({length:120},(_,i)=>i%8));
 const totals=Array.from({length:3},()=>({bookings:0,added:0,breaches:0,covered:0}));
 let trials=0;
 for(const demand of [2,3,5])for(const change of [-2,0,2])for(const first of [2,3])
 for(const start of [5,6,7,8,9,10])for(const length of [1,2,3,4]){
   const base=simulate(groups,{...settings,demand,lag:1,outageDay:first,outage:1,notice:"surprise"})[0];
   const p=repeatDisruption(base,5,start,length,change);
   const old=chargeLearning(p,5,8,"recovery",null,1),renew=chargeLearning(p,5,8,"renew",null,1);
   const filled=fillIdle(p,renew,8);
   const balanced=balanceSamples(filled.bookings,templates,p.days.slice(0,10).map(d=>d.expectedLag));
   assert.deepEqual(balanced.map(b=>[b.day,b.release]),filled.bookings.map(b=>[b.day,b.release]));
   assert.equal(new Set(balanced.map(b=>b.index)).size,balanced.length);
   const counts=Array(8).fill(0);
   for(const b of balanced){
     assert.equal(Math.floor(b.index/12),b.day);
     // Bookings are returned in arrival order, not selection order.
     // Test the final distribution at the end of each day's allocation.
     counts[templates[b.index]]++;
     if(b===balanced.filter(t=>t.day===b.day).at(-1))
       assert.ok(Math.max(...counts)-Math.min(...counts)<=1);
   }
   for(const x of selection){
     const scores=[filled.bookings,balanced].map((bookings,i)=>{
       const replay=learnAfterRelease(x.cases,bookings);
       const s=scoreLearning(replay,x.cases.map(f=>f.errors));
       x.covered[i]+=s.covered;
       x.score[i]+=s.interval;
       return s.interval;
     });
     if(scores[0]-scores[1]>1e-8)x.wins++;
     if(scores[1]-scores[0]>1e-8)x.losses++;
   }
   assert.deepEqual(filled.done,renew.done);
   assert.equal(new Set(filled.bookings.map(b=>b.index)).size,filled.bookings.length);
   assert.ok(filled.bookings.length<=15);
   const control=repeatDisruption(base,5,start,0,0);
   const early=chargeLearning(control,5,8,"renew",null,1);
   assert.deepEqual(early.days.slice(0,Math.min(start-1,5)),renew.days.slice(0,Math.min(start-1,5)));
   for(const [k,s] of [old,renew,filled].entries()){
     const completed=[];
     let pending=0;
     for(const d of s.days){
       const day=d.day;
       const down=day===first-1||day>=start-1&&day<start-1+length;
       if(day<10)pending+=Math.max(0,demand+(day===4?4:0)+(day>=5?change:0));
       const booked=s.bookings.filter(b=>b.day===day).length;
       assert.equal(d.used,booked);
       if(down)assert.equal(booked,0);
       const served=down?0:Math.min(pending,5-booked);
       pending-=served;
       for(let i=0;i<served;i++)completed.push(day);
       assert.equal(d.pending,pending);
     }
     assert.equal(pending,0);
     assert.deepEqual(completed,s.done);
     totals[k].bookings+=s.bookings.length;
     totals[k].added+=s.added;
     totals[k].breaches+=s.done.filter((d,i)=>d>p.jobs[i].done+1).length;
     totals[k].covered+=scoreLearning(learnAfterRelease(fits,s.bookings),fits.map(f=>f.errors)).covered;
   }
   trials++;
 }
 const late=simulate(groups,{...settings,demand:0,surge:0,outageDay:10,outage:4,backup:1})[0];
 assert.equal(late.days.length,10);
 const extended=repeatDisruption(late,5,6,1,10);
 assert.deepEqual(extended.days.slice(9,13).map(d=>d.available),[1,1,1,1]);
 const same=[{index:7,day:0,release:0},{index:15,day:1,release:1}];
 assert.deepEqual(balanceSamples(same,templates,Array(10).fill(0)),same);
 assert.throws(()=>balanceSamples([...same,same[0]],templates,Array(10).fill(1)),RangeError);
 console.log({trials,totals});
 for(const x of selection)console.log(x.factor,x.covered,x.score.map(n=>n/(trials*360)),x.wins,x.losses);
}
