"use strict";
const assert=require("node:assert/strict");
const {readingSchedules,sharedCalendar}=require("../src/individual_growth");
const pattern=[22,26,30,34].flatMap(week=>[0,1,2].map(metric=>({week,metric})));
const {schedules}=readingSchedules(pattern,26);
const report={settings:{pattern,inputs:{anchor:{week:18}}},schedules};
const ledger=schedules.map(s=>({cost:4*s.visits.length+s.readings,fits:true}));
const limits={intake:10,weeks:8,slots:15,readings:60,funds:2500};
const run=(options={},entries=ledger)=>sharedCalendar(report,{costs:{ledger:entries}},{...limits,...options});
for(const bad of [{intake:0},{weeks:53},{weeks:1.5},{slots:-1},{readings:NaN},{funds:null},{funds:Infinity}])
 assert.throws(()=>run(bad),RangeError);
const [full,early,late]=run().plans;
assert.deepEqual([early.cost,late.cost],[1680,1680]);
assert.deepEqual([early.missedSlots,late.missedSlots],[40,20]);
assert.equal(late.calendar.at(-1).week,23);
assert.deepEqual(late.calendar[15],{week:15,visits:10,readings:30,extraSlots:0,extraReadings:0});
assert.equal(full.calendar[8].visits,20);
assert.equal(run({},ledger.map(x=>({...x,fits:false}))).plans.length,0);
assert.equal(run({funds:0},ledger.map(x=>({...x,cost:0}))).plans[0].maxIntake,7);
for(const weeks of [1,4,5,8,9,17,52])for(const options of [
 {slots:0},{readings:0},{funds:0},{slots:12},{readings:17},{funds:400},{slots:100,readings:300,funds:100000}
]){
 const args={weeks,...options};
 const result=run(args);
 for(const [i,p] of result.plans.entries()){
   const s=schedules[i];
   for(const row of p.calendar){
     // Invert time to count active intakes independently of the forward calendar.
     const due=w=>row.week-(w-18)>=0&&row.week-(w-18)<weeks;
     assert.equal(row.visits,10*s.visits.filter(due).length);
     assert.equal(row.readings,10*s.indices.filter(k=>due(pattern[k].week)).length);
   }
   assert.equal(p.calendar.reduce((a,b)=>a+b.visits,0),result.histories*s.visits.length);
   assert.equal(p.calendar.reduce((a,b)=>a+b.readings,0),result.histories*s.readings);
   assert.equal(p.fits,p.maxIntake>=10);
   if(p.maxIntake)assert.ok(run({...args,intake:p.maxIntake}).plans[i].fits);
   assert.ok(!run({...args,intake:p.maxIntake+1}).plans[i].fits);
 }
}
console.log("Shared calendar passed for 49 scenarios across",schedules.length,"schedules");

for(const bad of [{delay:4},{delay:-1},{delay:1.1},{closure:-2},{closure:81},{closure:null}])
 assert.throws(()=>run(bad),RangeError);
const closed=run({delay:0,closure:23}).plans[2];
assert.equal(closed.queue.unserved,30);
assert.equal(closed.queue.onTime,210);
const recovered=run({delay:1,closure:23}).plans[2];
assert.equal(recovered.queue.timeline.at(-1).late,10);
assert.equal(recovered.queue.timeline.at(-1).usedReadings,30);
assert.equal(recovered.queue.timeline.at(-1).waiting,0);
assert.deepEqual(recovered.calendar,late.calendar);
assert.equal(recovered.maxIntake,late.maxIntake);
assert.equal(recovered.cost,late.cost);
assert.equal(run({delay:3,readings:2}).plans[0].queue.unserved,320);
assert.equal(run({delay:3,slots:0}).plans[0].queue.unserved,320);

// Independent reference with individual appointments and uneven bundle sizes.
const mixedPattern=pattern.filter(({week,metric})=>week===22||week===34||metric===0);
const selected=readingSchedules(mixedPattern,26).schedules[0];
const mixed={settings:{...report.settings,pattern:mixedPattern,weeks:[22,26,30,34,38]},boundaries:[26,30,34],schedules:[selected]};
function reference(args){
 const jobs=[];
 for(let start=0;start<args.weeks;start++)for(let n=0;n<args.intake;n++)for(const week of selected.visits)
   jobs.push({id:start*args.intake+n,scheduled:week,actual:null,due:start+week-18,start,size:mixedPattern.filter(x=>x.week===week).length});
 jobs.sort((a,b)=>a.due-b.due||a.start-b.start);
 const end=jobs.at(-1).due+args.delay;
 const counts=Array(args.delay+1).fill(0);
 const weekly=[];
 for(let week=0;week<=end;week++){
   let used=0,visits=0,waiting=0,expired=0;
   for(const job of jobs){
     if(job.done||job.due>week)continue;
     if(week!==args.closure&&visits<args.slots&&used+job.size<=args.readings){
       job.actual=18+week-job.start;
       visits++;
       used+=job.size;
       counts[week-job.due]++;
       job.done=true;
     }else if(job.due+args.delay===week){
       expired++;
       job.done=true;
     }else waiting++;
   }
   weekly.push([visits,used,waiting,expired]);
 }
 assert.ok(jobs.every(j=>j.done));
 const paths=Array.from({length:args.intake*args.weeks},(_,i)=>jobs.filter(j=>j.id===i).map(j=>j.actual));
 // Replay served appointments onto an explicit circular roster, one at a time.
 const rotating=paths.map(path=>path.map(()=>null));
 for(let start=0;start<args.weeks;start++){
   const roster=Array.from({length:args.intake},(_,i)=>start*args.intake+i);
   for(const [j,week] of selected.visits.entries()){
     for(const job of jobs){
       if(job.start!==start||job.scheduled!==week||job.actual===null)continue;
       const id=roster.shift();
       rotating[id][j]=job.actual;
       roster.push(id);
     }
   }
 }
 return {weekly,counts,paths,rotating};
}
let scenarios=0;
for(const delay of [0,1,2,3])for(const closure of [-1,4,11,23,24])for(const readings of [0,2,5,11,21]){
 const args={...limits,intake:3,slots:5,delay,closure,readings};
 const {queue:q,access,rotating,rotationEffect}=sharedCalendar(mixed,{costs:{ledger:[ledger[0]]}},args).plans[0];
 const expected=reference(args);
 const expanded=[];
 for(const path of access.paths){
   assert.equal(path.start*args.intake+path.firstRank-1,expanded.length);
   for(let j=0;j<path.count;j++)expanded.push(path.actual);
 }
 const rotated=rotating.paths.flatMap(p=>Array(p.count).fill(p.actual));
 assert.deepEqual(rotated,expected.rotating);
 assert.equal(rotating.repeatedMisses,rotated.filter(p=>p.filter(w=>w===null).length>=2).length);
 assert.equal(access.repeatedMisses,expanded.filter(p=>p.filter(w=>w===null).length>=2).length);
 for(const d of rotationEffect){
   const counts={after:d.after,gained:0,lost:0,earlier:0,later:0,sameWeek:0,neither:0};
   const first=p=>Math.min(...p.filter(w=>w>d.after&&w<38));
   expected.paths.forEach((p,i)=>{
     const a=first(p),b=first(expected.rotating[i]);
     if(a===b){
       if(a===Infinity)counts.neither++;else counts.sameWeek++;
     }else if(a===Infinity)counts.gained++;
     else if(b===Infinity)counts.lost++;
     else if(b<a)counts.earlier++;
     else counts.later++;
   });
   assert.deepEqual(d,counts);
 }
 assert.deepEqual(expanded,expected.paths);
 assert.equal(access.complete,expected.paths.filter(p=>p.every(w=>w!==null)).length);
 assert.equal(access.none,expected.paths.filter(p=>p.every(w=>w===null)).length);
 assert.equal(access.complete+access.partial+access.none,expected.paths.length);
 for(const change of access.changes){
   const waits=expected.paths.map(p=>p.find(w=>w>change.after&&w<38)).filter(w=>w!==undefined).map(w=>w-change.after);
   assert.equal(change.observed,waits.length);
   assert.equal(change.without,expected.paths.length-waits.length);
   assert.equal(change.meanWait,waits.length?waits.reduce((x,y)=>x+y,0)/waits.length:null);
   assert.equal(change.planned-change.lost+change.gained,change.observed);
 }
 assert.deepEqual(q.servedByDelay,expected.counts);
 assert.deepEqual(q.timeline.map(w=>[w.onTime+w.late,w.usedReadings,w.waiting,w.expired]),expected.weekly);
 assert.equal(q.onTime+q.late+q.unserved,96);
 assert.equal(q.timeline.at(-1).waiting,0);
 scenarios++;
}
console.log("Individual visit comparison passed",scenarios,"scenarios");
for(const delay of [0,1,2,3]){
 const {onTime,late,unserved,peakWaiting}=run({delay,closure:23}).plans[2].queue;
 console.log({delay,onTime,late,unserved,peakWaiting});
}

const timing={...report,settings:{...report.settings,weeks:[22,26,30,34,38]},boundaries:[26,30,34]};
const trace=delay=>sharedCalendar(timing,{costs:{ledger}},{...limits,delay,closure:23}).plans[2].access;
assert.equal(trace(0).changes[1].lost,10);
assert.equal(trace(0).changes[2].meanWait,null);
assert.equal(trace(1).changes[2].gained,10);
assert.equal(trace(1).changes[2].meanWait,1);
const earlier={...timing,settings:{...timing.settings,weeks:[22,26,30,34,35]}};
assert.equal(sharedCalendar(earlier,{costs:{ledger}},{...limits,delay:1,closure:23}).plans[2].access.changes[2].observed,0);
assert.throws(()=>sharedCalendar({...timing,settings:report.settings},{costs:{ledger}},limits),RangeError);
const large=sharedCalendar(timing,{costs:{ledger}},{...limits,intake:10000,weeks:52,delay:3}).plans[0].access;
assert.equal(large.histories,520000);
assert.equal(large.paths.reduce((sum,p)=>sum+p.count,0),large.histories);
console.log("Grouped paths",large.paths.length,"for",large.histories,"histories");
for(const delay of [0,1,2]){
 const {complete,partial,none,changes}=trace(delay);
 console.log({delay,complete,partial,none,after30:changes[1],after34:changes[2]});
}

const policy=sharedCalendar(timing,{costs:{ledger}},{...limits,closure:23}).plans[1];
assert.deepEqual([policy.access.complete,policy.access.repeatedMisses],[60,20]);
assert.deepEqual([policy.rotating.complete,policy.rotating.repeatedMisses],[40,0]);
const split=sharedCalendar(timing,{costs:{ledger}},{...limits,weeks:1,slots:5}).plans[0];
assert.deepEqual(split.rotationEffect[1],{after:30,gained:5,lost:5,earlier:0,later:0,sameWeek:0,neither:0});
assert.deepEqual(split.rotationEffect[0],{after:26,gained:5,lost:0,earlier:0,later:0,sameWeek:5,neither:0});
console.log("Paired rotation and offsetting gains and losses passed");
