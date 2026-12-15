"use strict";
const assert=require("node:assert/strict");
const {jointUpdate}=require("../src/joint_update");
const scans=[{week:18,sizes:[149,125,26]},{week:24,sizes:[217,196,43]},{week:32,sizes:[295,284,61]}];
const options={scans,now:32,step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3};
const run=overrides=>jointUpdate({...options,...overrides});
for(const bad of [{now:24},{noise:0},{scans:[scans[1],scans[0]]},{scans:[scans[0],{week:25,sizes:[1,2,3]}]},
 {scans:[{week:15,sizes:[1,null,3]}]},{persistence:1.01},{residual:NaN}])assert.throws(()=>run(bad),RangeError);
const full=run(),early=run({now:24,scans:scans.slice(0,2)});
assert.deepEqual(full.trace[0],early.trace[0]);
assert.deepEqual(full.trace[0].forecast,full.trace[0].baseline);
const changed=run({scans:[...scans.slice(0,2),{week:32,sizes:[301,290,64]}]});
for(const key of ["forecast","baseline"]){
 const means=r=>r.trace[1][key].map(x=>x.mean);
 assert.deepEqual(means(full),means(changed));
 assert.deepEqual(means(full),early.future[1][key==="forecast"?"updated":"baseline"].map(x=>x.mean));
}
assert.notDeepEqual(full.state.mean,changed.state.mean);
assert.deepEqual(full.state.cov,changed.state.cov);
assert.deepEqual(early.future.slice(1),run({now:28,scans:scans.slice(0,2)}).future);
const independent={headAbdomen:0,headFemur:0,residual:0};
const altered=[scans[0],{week:24,sizes:[230,196,43]}];
const next=opts=>run({scans:scans.slice(0,2),now:24,...opts}).future[0].updated[2].mean;
assert.equal(next(independent),next({...independent,scans:altered}));
assert.notEqual(next({}),next({scans:altered}));
for(const p of [-1,0,1])for(const s of [-1,1]){
 const r=run({persistence:p,spread:0,headAbdomen:s,headFemur:-s,noise:.5});
 for(const state of [r.state,...r.future.map(x=>x.state)])
   for(const [i,row] of state.cov.entries()){
     assert.ok(row[i]>=-1e-10);
     assert.ok(row.every((x,j)=>Number.isFinite(x)&&Math.abs(x-state.cov[j][i])<1e-10));
   }
}
console.log("Visible prefix, matched forecast timing, cross-measurement updates and singular rate cases passed");
for(let mask=0;mask<64;mask++){
 const visits=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>
   !j||(mask&(1<<(3*(j-1)+i)))?x:null)}));
 const r=run({partial:true,scans:visits});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(r.inputs))),r);
 for(const [j,t] of r.trace.entries()){
   assert.equal(t.baseline===null,visits[j].sizes.includes(null));
   for(const [i,x] of t.forecast.entries())assert.equal(x.error===null,visits[j+1].sizes[i]===null);
 }
 assert.equal(r.future[0].baseline===null,visits[2].sizes.includes(null));
 if(mask===63)assert.deepEqual(r.future,full.future);
 if(mask===0)assert.deepEqual(r.state,
   run({scans:visits.slice(0,2),partial:true,now:24}).future[1].state);
}
for(const invalid of [false,"true",1])assert.throws(()=>run({partial:invalid,scans:[scans[0],{week:24,sizes:[1,null,2]}]}),RangeError);
assert.throws(()=>run({partial:true,scans:[{week:18,sizes:[null,2,3]}]}),RangeError);
console.log("All 64 two-visit availability patterns and replay exports passed");
const schedule=w=>[[18,18,18],[w,24,24],[32,32,32]];
const delayed=(w,now=32)=>run({arrivals:schedule(w),now});
const absent=run({partial:true,scans:[scans[0],{week:24,sizes:[null,196,43]},scans[2]]});
const pending=delayed(33),received=delayed(33,33);
assert.deepEqual(pending.future,absent.future);
assert.deepEqual(received.future,full.future);
assert.deepEqual(pending.trace[1],received.trace[1]);
assert.deepEqual(pending.trace[0].posterior,received.trace[0].posterior);
assert.equal(pending.trace[0].forecast[0].error,null);
assert.equal(received.trace[0].forecast[0].error,full.trace[0].forecast[0].error);
assert.equal(pending.inputs.scans[1].sizes[0],null);
assert.deepEqual(run({arrivals:schedule(33),scans:[scans[0],{week:24,sizes:[9999,196,43]},scans[2]]}),pending);
for(let w=24;w<=40;w++){
 const r=delayed(w);
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(r.inputs))),r);
 assert.deepEqual(r.trace[1].forecast,(w<32?full:absent).trace[1].forecast);
 assert.deepEqual(r.trace[1].posterior,(w<=32?full:absent).state);
 assert.deepEqual(r.trace[1].baseline,(w<32?full:absent).trace[1].baseline);
}
for(const arrivals of [null,[],schedule(23),schedule(41),schedule(31.5),schedule(null),[[19,18,18],...schedule(24).slice(1)]])
 assert.throws(()=>run({arrivals}),RangeError);
console.log("Arrival timing passed", [pending,received].map(r=>[r.trace[1].forecast[0].mean,r.future[0].updated[0].mean]));
const batches=run({arrivals:[[18,18,18],[35,33,24],[33,34,32]],now:35});
assert.deepEqual(batches.revisions.map(r=>r.week),[32,33,34,35]);
for(const row of batches.revisions){
 const prior=run({arrivals:batches.inputs.arrivals,now:row.week});
 assert.deepEqual(row.projections,prior.future.map(f=>({week:f.week,sizes:f.updated})));
 assert.deepEqual(prior.revisions,batches.revisions.filter(r=>r.week<=row.week));
}
console.log("Grouped, out-of-order reports preserved every earlier projection");
const {reportQueue}=require("../src/joint_update");
const weeks=[18,24,32];
let compared=0;
for(const backlog of [0,1,6,100])for(const other of [0,3,50])for(const closed of [0,2,4]){
 let prior=null;
 for(let capacity=0;capacity<=50;capacity++){
   const plan=reportQueue(weeks,{capacity,backlog,other,closed});
   const line=Array(backlog).fill(null);
   const expected=[[18,18,18],Array(3).fill(null),Array(3).fill(null)];
   for(let week=24;week<=40;week++){
     const opening=line.length;
     line.push(...Array(other).fill(null));
     const j=weeks.indexOf(week);
     if(j>0)for(let i=0;i<3;i++)line.push({j,i});
     const slots=week-24<closed?0:capacity;
     const served=line.splice(0,slots);
     for(const task of served)if(task)expected[task.j][task.i]=week;
     assert.deepEqual(plan.ledger[week-24],{week,opening,other,added:j>0?3:0,slots,
       completed:served.length,released:served.filter(Boolean).length,waiting:line.length});
   }
   assert.deepEqual(plan.arrivals,expected);
   if(prior)plan.arrivals.flat().forEach((w,i)=>assert.ok((w??Infinity)<=(prior[i]??Infinity)));
   prior=plan.arrivals.flat();
   compared++;
 }
}
const queue={backlog:6,other:3,capacity:4,closed:0};
const queued=run({queue});
assert.deepEqual(queued.reporting.arrivals,[[18,18,18],[26,26,26],[33,33,33]]);
assert.equal(queued.reporting.minimum,6);
assert.equal(queued.reporting.pending,3);
assert.deepEqual(queued.inputs.scans[2].sizes,[null,null,null]);
assert.deepEqual(queued,run({queue,scans:[...scans.slice(0,2),{week:32,sizes:[999,888,777]}]}));
assert.deepEqual(queued.future,run({arrivals:queued.reporting.arrivals}).future);
assert.deepEqual(run({queue,now:33}).future,full.future);
assert.deepEqual(run({queue:{...queue,capacity:6}}).future,full.future);
for(const capacity of [0,1,4,5,6,50]){
 const r=run({queue:{...queue,capacity}});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(r.inputs))),r);
 assert.equal(r.reporting.pending===0,capacity>=6);
}
assert.equal(run({queue:{...queue,other:50}}).reporting.minimum,null);
assert.equal(run({queue:{...queue,capacity:0},now:40}).reporting.pending,6);
for(const bad of [{capacity:-1},{other:51},{backlog:1.5},{closed:5}])
 assert.throws(()=>run({queue:{...queue,...bad}}),RangeError);
assert.throws(()=>run({queue,arrivals:schedule(24)}),RangeError);
console.log(compared,"workload comparisons passed",queued.future[0].updated[0]);
const burst={extra:5,duration:2};
const stress=run({queue:{...queue,capacity:6,surge:burst}});
assert.deepEqual(stress.reporting.surge.worstStarts,[30,31,32]);
assert.equal(stress.reporting.surge.allStartsMinimum,11);
assert.deepEqual(stress.reporting.surge.rows.map(r=>r.pending),[0,0,0,0,0,1,3,3,3]);
function independentArrivals(settings,start,capacity){
 const waiting=Array(settings.backlog).fill(null);
 const result=[[18,18,18],[null,null,null],[null,null,null]];
 for(let w=24;w<=40;w++){
   const high=w>=start&&w<start+settings.surge.duration;
   for(let i=0;i<settings.other+(high?settings.surge.extra:0);i++)waiting.push(null);
   if(w===24||w===32)for(let i=0;i<3;i++)waiting.push([w===24?1:2,i]);
   if(w>=24+settings.closed)for(const job of waiting.splice(0,capacity))if(job)result[job[0]][job[1]]=w;
 }
 return result;
}
let checked=0;
for(const now of [32,33,40])for(const settings of [
 {...queue,capacity:6,surge:burst},{...queue,capacity:0,surge:burst},
 {...queue,closed:4,surge:{extra:50,duration:8}},
 {...queue,capacity:40,other:49,surge:{extra:1,duration:1}}]){
 const study=run({queue:settings,now});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(study.inputs))),study);
 assert.equal(study.reporting.surge.rows.length,now-23);
 for(const row of study.reporting.surge.rows){
   const arrivals=independentArrivals(settings,row.start,settings.capacity);
   assert.deepEqual(row.arrivals,arrivals);
   const count=dates=>dates.flat().filter(w=>w===null||w>now).length;
   assert.equal(row.pending,count(arrivals));
   let minimum=null;
   for(let c=1;c<=50;c++)if(!count(independentArrivals(settings,row.start,c))){minimum=c;break;}
   assert.equal(row.minimum,minimum);
   const masked=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((v,i)=>
     arrivals[j][i]===null||arrivals[j][i]>now?null:v)}));
   const expected=run({scans:masked,partial:true,now});
   assert.deepEqual(row.projections,expected.future.map(f=>({week:f.week,sizes:f.updated})));
   checked++;
 }
}
for(const surge of [null,{...burst,duration:0},{...burst,extra:51},{...burst,extra:0.1}])
 assert.throws(()=>run({queue:{...queue,surge}}),RangeError);
console.log(checked,"independent workload, capacity and projection checks passed");
const partner={capacity:8,other:4,backlog:0,limit:4,shared:true};
const linked=run({queue:{...queue,partner,surge:burst}});
assert.equal(linked.reporting.minimum,2);
assert.equal(linked.reporting.surge.allStartsMinimum,11);
assert.equal(linked.reporting.isolated.surge.allStartsMinimum,11);
assert.deepEqual(linked.reporting.isolated.projections,queued.future.map(f=>({week:f.week,sizes:f.updated})));
assert.equal(run({queue:{...queue,partner:{...partner,shared:false},surge:burst}}).reporting.surge.allStartsMinimum,7);
assert.equal(run({queue:{...queue,capacity:0,partner:{...partner,capacity:50,limit:50}}}).reporting.minimum,0);
for(const bad of [null,{...partner,shared:1},{...partner,limit:-1},{...partner,backlog:101},{...partner,capacity:1.5}])
 assert.throws(()=>run({queue:{...queue,partner:bad}}),RangeError);
let pairs=0;
for(const shared of [false,true])for(const limit of [0,2,4])for(const closed of [0,4])
 for(const capacity of [0,4,9])for(const backlog of [0,12]){
 const config={...queue,closed,capacity,partner:{...partner,limit,shared,backlog},surge:burst};
 const replay=run({queue:config});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(replay.inputs))),replay);
 const {reporting}=replay;
 const solo=run({queue:{...queue,closed,capacity,surge:burst}});
 assert.deepEqual(reporting.isolated.surge,solo.reporting.surge);
 assert.deepEqual(reporting.isolated.arrivals,solo.reporting.arrivals);
 for(const row of [reporting,...reporting.surge.rows]){
   const home=Array(queue.backlog).fill(null),remote=Array(backlog).fill(null);
   const expected=[[18,18,18],[null,null,null],[null,null,null]];
   for(const t of row.ledger){
     const w=t.week;
     const increase=w>=row.start&&w<row.start+2?5:0;
     remote.push(...Array(partner.other+(shared?increase:0)).fill(null));
     home.push(...Array(queue.other+increase).fill(null));
     if(w===24||w===32)for(let i=0;i<3;i++)home.push([w===24?1:2,i]);
     const own=remote.splice(0,partner.capacity).length;
     const served=home.splice(0,w<24+closed?0:capacity);
     const helped=home.splice(0,Math.min(limit,partner.capacity-own));
     for(const job of served.concat(helped))if(job)expected[job[0]][job[1]]=w;
     assert.deepEqual([t.waiting,t.support.waiting,t.support.own,t.support.helped,t.completed],
       [home.length,remote.length,own,helped.length,served.length+helped.length]);
   }
   assert.deepEqual(row.arrivals,expected);
   const masked=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>expected[j][i]&&expected[j][i]<=32?x:null)}));
   const projections=run({scans:masked,partial:true}).future.map(f=>({week:f.week,sizes:f.updated}));
   assert.deepEqual(row.projections??replay.future.map(f=>({week:f.week,sizes:f.updated})),projections);
   pairs++;
 }
}
console.log(pairs,"two-site workload and forecast comparisons passed");
const disruption={...queue,partner,surge:burst,outageWeeks:2};
const interrupted=run({queue:disruption});
const grid=interrupted.reporting.interruptions;
assert.equal(grid.rows.length,90);
assert.equal(grid.minimum,11);
assert.equal(grid.worstExtra,3);
const witness=grid.rows[grid.witness];
assert.deepEqual([witness.start,witness.surge,witness.pending,witness.minimum],[30,28,3,5]);
assert.deepEqual(witness.arrivals[2],[33,33,33]);
for(const outageWeeks of [null,0,-1,1.5,9])assert.throws(()=>run({queue:{...disruption,outageWeeks}}),RangeError);
assert.throws(()=>run({queue:{...queue,outageWeeks:1}}),RangeError);
function simulateLink(config,start,surge,slots,rule,work=[]){
 let credits=config.recoverySlots;
 const local=Array(config.backlog).fill(null),partnerLine=Array(config.partner.backlog).fill(null);
 const dates=[[18,18,18],[null,null,null],[null,null,null]];
 for(let w=24;w<=40;w++){
   const extra=surge!==null&&w>=surge&&w<surge+config.surge.duration?config.surge.extra:0;
   local.push(...Array(config.other+extra).fill(null));
   partnerLine.push(...Array(config.partner.other+(config.partner.shared?extra:0)).fill(null));
   if(w===24||w===32)for(let i=0;i<3;i++)local.push([w===24?1:2,i]);
   const own=partnerLine.splice(0,config.partner.capacity);
   const finished=local.splice(0,w>=24+config.closed?slots:0);
   if(start===null||w<start||w>=start+config.outageWeeks)
     finished.push(...local.splice(0,Math.min(config.partner.limit,config.partner.capacity-own.length)));
   if(rule&&w>=24+config.closed&&w>=start&&
     (rule==="flex"||(rule==="first"?w===start:w===start+config.outageWeeks))){
     const batch=local.splice(0,credits);
     credits-=batch.length;
     finished.push(...batch);
     if(batch.length&&w<=32)work.push({week:w,slots:batch.length});
   }
   for(const job of finished)if(job)dates[job[0]][job[1]]=w;
 }
 return dates;
}
let checks=0;
for(const cfg of [disruption,{...disruption,outageWeeks:1,closed:2,partner:{...partner,shared:false}},
 {...disruption,capacity:0,outageWeeks:8,surge:undefined},
 {...disruption,other:50,partner:{...partner,limit:0}}]){
 const replay=run({queue:cfg});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(replay.inputs))),replay);
 const rows=replay.reporting.interruptions.rows;
 assert.equal(new Set(rows.map(r=>[r.start,r.surge].join("/"))).size,cfg.surge?90:9);
 for(const row of rows){
   const dates=simulateLink(cfg,row.start,row.surge,cfg.capacity);
   const pending=d=>d.flat().filter(w=>w===null||w>32).length;
   assert.deepEqual(row.arrivals,dates);
   assert.equal(row.pending,pending(dates));
   assert.equal(row.extraPending,row.pending-pending(simulateLink(cfg,null,row.surge,cfg.capacity)));
   assert.ok(row.extraPending>=0);
   let minimum=null;
   for(let slots=0;slots<=50;slots++)if(!pending(simulateLink(cfg,row.start,row.surge,slots))){minimum=slots;break;}
   assert.equal(row.minimum,minimum);
   const sizes=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((x,i)=>dates[j][i]&&dates[j][i]<=32?x:null)}));
   const manual=run({scans:sizes,partial:true,arrivals:dates});
   assert.deepEqual(row.projections,manual.future.map(f=>({week:f.week,sizes:f.updated})));
   checks++;
 }
}
console.log(checks,"outage, matched demand, recovery, threshold and projection comparisons passed");
const recover=run({queue:{...disruption,recoverySlots:4}});
assert.deepEqual(Object.values(recover.reporting.interruptions.recovery).map(x=>x.onTime),[40,49,45,57]);
for(const recoverySlots of [0,51,1.5,null])
 assert.throws(()=>run({queue:{...disruption,recoverySlots}}),RangeError);
assert.throws(()=>run({queue:{...queue,recoverySlots:4}}),RangeError);
let budgetChecks=0,missingChecks=0;
for(const config of [{...disruption,recoverySlots:4},
 {...disruption,capacity:1,closed:3,partner:{...partner,limit:0},recoverySlots:50},
 {...disruption,closed:2,recoverySlots:1,outageWeeks:8,partner:{...partner,shared:false}}]){
 const replay=run({queue:config});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(replay.inputs))),replay);
 const replaced=replay.inputs.scans.map(s=>({week:s.week,sizes:s.sizes.map(v=>v??98765)}));
 assert.deepEqual(run({queue:config,scans:replaced}),replay);
 for(const row of replay.reporting.interruptions.rows){
   for(const [rule,r] of Object.entries(row.recovery)){
     const work=[];
     const dates=simulateLink(config,row.start,row.surge,config.capacity,rule,work);
     assert.deepEqual(r.arrivals,dates);
     assert.deepEqual(r.work,work);
     assert.equal(r.used,work.reduce((n,t)=>n+t.slots,0));
     assert.ok(r.used<=config.recoverySlots);
     assert.equal(r.pending,dates.flat().filter(x=>x===null||x>32).length);
     assert.ok(r.pending<=row.pending);
     const unavailable=dates.flat().filter((w,i)=>w!==null&&w<=32&&replay.inputs.scans[Math.floor(i/3)].sizes[i%3]===null).length;
     if(unavailable){
       assert.equal(r.unavailable,unavailable);
       assert.equal(r.projections,null);
       missingChecks++;
     }else{
       const masked=scans.map((s,j)=>({week:s.week,sizes:s.sizes.map((v,i)=>dates[j][i]&&dates[j][i]<=32?v:null)}));
       assert.deepEqual(r.projections,run({scans:masked,partial:true,arrivals:dates}).future.map(f=>({week:f.week,sizes:f.updated})));
     }
     budgetChecks++;
   }
 }
}
assert.ok(missingChecks>0);
console.log(budgetChecks,"recovery checks including",missingChecks,"unavailable projections passed");
const pricing={credits:4,perSlot:1,premium:1};
const pricedQueue={...disruption,recoverySlots:4,pricing};
const prices=run({queue:pricedQueue}).reporting.interruptions.priced;
assert.deepEqual(Object.values(prices).map(p=>p.onTime),[49,45,52]);
assert.equal(run({queue:{...pricedQueue,pricing:{...pricing,premium:2}}}).reporting.interruptions.priced.flex.onTime,41);
for(const bad of [null,{}, {...pricing,credits:-1},{...pricing,credits:101},{...pricing,perSlot:0},{...pricing,premium:0.5}])
 assert.throws(()=>run({queue:{...pricedQueue,pricing:bad}}),RangeError);
assert.throws(()=>run({queue:{...disruption,pricing}}),RangeError);
let costsChecked=0;
for(const config of [pricedQueue,{...pricedQueue,pricing:{credits:0,perSlot:3,premium:2}},
 {...pricedQueue,closed:2,recoverySlots:7,pricing:{credits:100,perSlot:2,premium:0}},
 {...pricedQueue,partner:{...partner,limit:0},capacity:1,recoverySlots:12,pricing:{credits:19,perSlot:2,premium:3}}]){
 const report=run({queue:config});
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(report.inputs))),report);
 const {rows,priced}=report.reporting.interruptions;
 for(const [rule,plan] of Object.entries(priced)){
   const fee=config.pricing.perSlot+(rule==="flex"?config.pricing.premium:0);
   const scores=Array(config.recoverySlots+1).fill(0);
   assert.equal(plan.cost,fee*plan.booked);
   assert.ok(plan.cost<=config.pricing.credits);
   assert.ok(plan.booked===config.recoverySlots||plan.cost+fee>config.pricing.credits);
   for(const row of rows){
     const option=row.priced[rule];
     let required=null;
     for(let slots=0;slots<scores.length;slots++){
       const work=[];
       const dates=simulateLink({...config,recoverySlots:slots},row.start,row.surge,config.capacity,rule,work);
       const pending=dates.flat().filter(x=>x===null||x>32).length;
       if(!pending){scores[slots]++;required??=slots;}
       if(slots===plan.booked){
         assert.equal(option.pending,pending);
         assert.deepEqual(option.arrivals,dates);
         assert.deepEqual(option.work,work);
         assert.ok(option.used<=slots);
       }
       costsChecked++;
     }
     assert.equal(option.minimum,required);
   }
   assert.equal(plan.onTime,scores[plan.booked]);
   assert.equal(plan.leastCost,fee*scores.indexOf(plan.onTime));
   assert.deepEqual(plan.curve,scores.map((onTime,slots)=>({slots,cost:slots*fee,onTime})));
 }
}
console.log(costsChecked,"independent booking, queue and deadline checks passed");
const widthCase={...pricedQueue,capacity:1,closed:3,partner:{...partner,limit:0},
 recoverySlots:50,pricing:{credits:100,perSlot:1,premium:1}};
let missingWidths=0;
for(const inputs of [{},{step:5,noise:0.5,spread:0,persistence:1,headAbdomen:1,headFemur:-1},
 {step:6,noise:9,spread:8,persistence:-.8,headAbdomen:-.3}]){
 const base=run({...inputs,queue:widthCase});
 const result=base.reporting.interruptions;
 assert.deepEqual(result.uncertainty.weeks,base.future.map(x=>x.week));
 const altered=run({...inputs,queue:widthCase,scans:scans.map(s=>({...s,sizes:s.sizes.map(x=>x+42)}))});
 assert.deepEqual(result.uncertainty,altered.reporting.interruptions.uncertainty);
 for(const row of result.rows){
   for(const choice of [row,...Object.values(row.recovery),...Object.values(row.priced)]){
     if(choice.projections===null)missingWidths++;
     const observed=scans.map((s,j)=>({...s,sizes:s.sizes.map((x,i)=>
       choice.arrivals[j][i]!==null&&choice.arrivals[j][i]<=32?x:null)}));
     const comparison=run({...inputs,scans:observed,partial:true});
     comparison.future.forEach((week,j)=>week.updated.forEach(({low,high},i)=>
       assert.ok(Math.abs(choice.widths[j][i]-(high-low))<1e-9)));
   }
 }
}
assert.ok(missingWidths>0);
assert.deepEqual(run({queue:pricedQueue,now:40}).reporting.interruptions.uncertainty.weeks,[]);
console.log("Widths checked against separate full replays including",missingWidths,"missing means");
for(const testNoise of [0,0.49,10.1,NaN,null,"6"])
 assert.throws(()=>run({queue:{...pricedQueue,testNoise}}),RangeError);
assert.throws(()=>run({queue:{...queue,testNoise:3}}),RangeError);
for(const cfg of [pricedQueue,widthCase]){
 const reference=run({queue:cfg});
 for(const testNoise of [0.5,3,6,10]){
   const result=run({queue:{...cfg,testNoise}});
   assert.deepEqual(result.future,reference.future);
   assert.deepEqual(result.trace,reference.trace);
   assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(result.inputs))),result);
   const study=result.reporting.interruptions;
   for(const [index,row] of study.rows.entries()){
     const base=reference.reporting.interruptions.rows[index];
     for(const key of ["first","restored","flex"]){
       const sample=row.priced[key];
       assert.deepEqual(sample.widths,base.priced[key].widths);
       assert.deepEqual(sample.projections,base.priced[key].projections);
       for(const probability of sample.coverage.flat()){
         assert.ok(probability>=0&&probability<=1);
         if(testNoise===3)assert.ok(Math.abs(probability-.8)<1e-9);
         if(testNoise<3)assert.ok(probability>=.8-1e-9);
         if(testNoise>3)assert.ok(probability<=.8+1e-9);
       }
     }
   }
 }
}
console.log("Matched and mismatched reading errors, unchanged forecasts and redacted replays passed");
for(const testBias of [null,1,[1,2],[0,NaN,0],[0,0,-11],[0,,0],["5",0,0]])
 assert.throws(()=>run({queue:{...pricedQueue,testBias}}),RangeError);
assert.throws(()=>run({queue:{...queue,testBias:[1,0,0]}}),RangeError);
for(const testBias of [[5,0,0],[0,0,-3],[3,-4,1]]){
 const testQueue={...pricedQueue,testBias,testNoise:6};
 const positive=run({queue:testQueue});
 const negative=run({queue:{...testQueue,testBias:testBias.map(x=>-x)}});
 const nominal=run({queue:{...pricedQueue,testNoise:6}});
 assert.deepEqual(positive.future,nominal.future);
 assert.deepEqual(positive.trace,nominal.trace);
 assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(positive.inputs))),positive);
 for(const [i,row] of positive.reporting.interruptions.rows.entries()){
   const a=row.priced.flex,b=negative.reporting.interruptions.rows[i].priced.flex;
   const base=nominal.reporting.interruptions.rows[i].priced.flex;
   assert.deepEqual(a.arrivals,base.arrivals);
   assert.deepEqual(a.coverage,b.coverage);
   assert.deepEqual(a.widths,base.widths);
   a.biases.flat().forEach((v,j)=>{
     assert.ok(Math.abs(v+b.biases.flat()[j])<1e-12);
     assert.ok(a.coverage.flat()[j]<=base.coverage.flat()[j]+1e-9);
   });
 }
}
const unrelated=run({headAbdomen:0,headFemur:0,residual:0,queue:{...pricedQueue,testBias:[5,0,0]}});
for(const row of unrelated.reporting.interruptions.rows)for(const plan of Object.values(row.priced)){
 for(const offsets of plan.biases)assert.ok(offsets[1]===0&&offsets[2]===0);
}
const noneVisible=run({queue:{...disruption,capacity:0,partner:{...partner,limit:0},testBias:[10,10,10]}});
assert.ok(noneVisible.reporting.interruptions.rows.every(row=>row.biases.flat().every(x=>x===0)));
console.log("Signed bias reversal, independent measurements, missing observations and validation passed");
for(const sharedError of [-.1,1.01,null,"1",Infinity])
 assert.throws(()=>run({queue:{...pricedQueue,sharedError}}),RangeError);
assert.throws(()=>run({queue:{...queue,sharedError:1}}),RangeError);
const sharedTest=run({queue:{...pricedQueue,sharedError:.8}}).reporting.interruptions;
console.log("Week 36 paired differences",sharedTest.uncertainty.priced.flex.horizons[0].metrics.map(m=>m.paired));
const loneScan=run({scans:scans.slice(0,2),now:24,queue:{...pricedQueue,sharedError:1}});
for(const row of loneScan.reporting.interruptions.rows)
 for(const plan of [row,...Object.values(row.priced)])assert.deepEqual(plan.coverage,plan.independentCoverage);
const repeated=[...scans,{week:36,sizes:[318,321,67]}];
for(const invalid of [[1],[0,1],[1,9],[1,2,1],[1,1.5],[1,,],null,"12"])
 assert.throws(()=>run({queue:{...pricedQueue,scanners:invalid}}),RangeError);
for(const invalid of [null,-.1,1.2,NaN,"1"])
 assert.throws(()=>run({queue:{...pricedQueue,commonShare:invalid}}),RangeError);
const pairedConfig={...pricedQueue,sharedError:.8,scanners:[1,2],commonShare:.5};
const pairedStats=run({queue:pairedConfig}).reporting.interruptions.uncertainty.priced.flex.horizons[0].metrics;
console.log("Scanner changes",pairedStats.map(x=>x.switchEffect));
for(const sharedError of [0,.4,1])for(const commonShare of [0,.5,1])
 for(const scanners of [[1,1,1],[1,2,1],[2,1,2],[1,2,3]]){
 const params={...options,scans:repeated,now:36};
 const q={...pricedQueue,capacity:20,testNoise:5,testBias:[2,-1,3],sharedError,scanners,commonShare};
 const study=jointUpdate({...params,queue:q});
 const sample=study.reporting.interruptions.rows[0];
 assert.equal(sample.pending,0);
 assert.deepEqual(study,jointUpdate(JSON.parse(JSON.stringify(study.inputs))));
 // Recover linear reading weights from unit perturbations to independent full forecasts.
 const direct=jointUpdate(params).future[0];
 const gains=[[],[],[]];
 for(let j=1;j<repeated.length;j++)for(let m=0;m<3;m++){
   const changed=structuredClone(params);
   changed.scans[j].sizes[m]++;
   const forecast=jointUpdate(changed).future[0];
   gains[m].push(forecast.updated.map((v,i)=>v.mean-direct.updated[i].mean));
 }
 for(let i=0;i<3;i++){
   let variance=direct.state.cov[i][i],bias=0;
   for(let m=0;m<3;m++){
     const sum=gains[m].reduce((n,col)=>n+col[i],0);
     const squares=gains[m].reduce((n,col)=>n+col[i]**2,0);
     const grouped=[...new Set(scanners)].map(id=>gains[m].reduce((n,col,j)=>n+(scanners[j]===id?col[i]:0),0));
     const deviceSquares=grouped.reduce((n,x)=>n+x*x,0);
     variance+=(25*(1-sharedError)-9)*squares+25*sharedError*(commonShare*sum**2+(1-commonShare)*deviceSquares);
     bias+=q.testBias[m]*sum;
   }
   assert.ok(Math.abs(sample.biases[0][i]-bias)<1e-9);
   const z=sample.widths[0][i]/2,sd=Math.sqrt(variance);
   const n=10000,dx=2*z/n;
   let integral=0;
   for(let k=0;k<n;k++)integral+=Math.exp(-.5*((-z+(k+.5)*dx-bias)/sd)**2);
   assert.ok(Math.abs(sample.coverage[0][i]-integral*dx/(sd*Math.sqrt(2*Math.PI)))<1e-8);
 }
}
const returned=ids=>jointUpdate({...options,scans:repeated,now:36,queue:{...pairedConfig,scanners:ids,capacity:20}}).reporting.interruptions.rows[0];
assert.deepEqual(returned([1,2,1]).coverage,returned([8,5,8]).coverage);
assert.notDeepEqual(returned([1,2,1]).coverage,returned([1,2,3]).coverage);
assert.notDeepEqual(returned([1,2,1]).coverage,returned([1,1,1]).coverage);
console.log("Single-visit, scanner return, renaming and three-visit influence checks passed");
const scannerModel={scanners:[1,1],sharedError:.8,commonShare:.5};
const adjusted=run({scannerModel});
for(const [ids,share,common,expected] of [[[1,1],.8,.5,.8],[[1,2],.8,.5,.4],[[2,1],1,0,0],[[1,1],1,0,1]]){
 const model={scanners:ids,sharedError:share,commonShare:common};
 const [pair]=run({scannerModel:model}).scannerDifferences;
 assert.deepEqual(pair.changes.map(x=>x.millimetres),[78,88,18]);
 assert.equal(pair.correlation,expected);
 assert.ok(Math.abs(pair.scannerDeviation**2-18*(1-expected))<1e-10);
 assert.ok(Math.abs(pair.independentDeviation**2-18)<1e-10);
 const hidden=run({scannerModel:model,arrivals:schedule(33)}).scannerDifferences[0];
 assert.deepEqual(hidden.changes.map(x=>x.millimetres),[null,88,18]);
}
assert.deepEqual(adjusted.future,full.future);
assert.deepEqual(adjusted.trace,full.trace);
assert.deepEqual(jointUpdate(JSON.parse(JSON.stringify(adjusted.inputs))),adjusted);
assert.notDeepEqual(adjusted.scannerForecast.future[0].updated,full.future[0].updated);
for(const model of [{...scannerModel,sharedError:0},{...scannerModel,scanners:[1,2],commonShare:0}]){
 const r=run({scannerModel:model});
 r.scannerForecast.future.forEach((f,j)=>f.updated.forEach((x,m)=>{
   for(const field of ["low","high","mean"])assert.ok(Math.abs(x[field]-r.future[j].updated[m][field])<1e-9);
 }));
}
for(const bad of [null,{}, {...scannerModel,commonShare:1.5},{...scannerModel,scanners:[1,0]}])
 assert.throws(()=>run({scannerModel:bad}),RangeError);
const delayedModel=run({scannerModel,arrivals:schedule(33)});
assert.deepEqual(delayedModel,run({scannerModel,arrivals:schedule(33),scans:[scans[0],{week:24,sizes:[9999,196,43]},scans[2]]}));
assert.deepEqual(run({scannerModel,queue}).scannerForecast,run({scannerModel,arrivals:queued.reporting.arrivals}).scannerForecast);
const back=ids=>jointUpdate({...options,scans:repeated,now:36,scannerModel:{...scannerModel,scanners:ids}}).scannerForecast;
assert.deepEqual(back([1,2,1]),back([5,3,5]));
assert.notDeepEqual(back([1,2,1]),back([1,2,3]));
const singular=run({scannerModel:{...scannerModel,sharedError:1},persistence:1,headAbdomen:1,headFemur:1});
assert.equal(singular.scannerForecast.status,"UNAVAILABLE");
assert.ok(singular.future.length>0);
console.log("Scanner forecast parity, redaction, return visits and degenerate covariance passed");
const heldScores=run({scannerModel,now:33,arrivals:schedule(33)}).scannerScores;
assert.equal(delayedModel.scannerScores.paired,5);
assert.equal(heldScores.paired,6);
assert.deepEqual(heldScores.visits[1],delayedModel.scannerScores.visits[1]);
assert.deepEqual(heldScores.visits[1],run({scannerModel,arrivals:schedule(32)}).scannerScores.visits[1]);
assert.deepEqual(adjusted.scannerScores.visits[1],run({scannerModel,arrivals:schedule(31)}).scannerScores.visits[1]);
assert.notDeepEqual(heldScores.visits[1],adjusted.scannerScores.visits[1]);
const perturbedScores=run({scannerModel,scans:[...scans.slice(0,2),{week:32,sizes:[500,100,150]}]}).scannerScores;
for(const model of ["scanner","independent"]){
 for(const [m,row] of perturbedScores.visits[1].readings.entries()){
   const forecast=row[model],original=adjusted.scannerScores.visits[1].readings[m][model];
   for(const key of ["mean","low","high"])assert.equal(forecast[key],original[key]);
   const miss=Math.max(row.value-forecast.high,forecast.low-row.value);
   assert.ok(miss>0);
   assert.equal(forecast.interval,forecast.high-forecast.low+10*miss);
 }
}
const emptyScores=run({scannerModel,queue:{...queue,capacity:0}}).scannerScores;
assert.equal(emptyScores.paired,0);
assert.equal(emptyScores.scanner,null);
assert.equal(emptyScores.independent,null);
assert.deepEqual(run({scannerModel,queue}).scannerScores,run({scannerModel,arrivals:queued.reporting.arrivals}).scannerScores);
console.log("Paired reading forecasts, timing cutoffs, missed intervals and zero scores passed");
