"use strict";
const assert=require("node:assert/strict");
const {scannerStudy}=require("../src/scanner_cohort");
const {jointCohortData,jointBatch}=require("../src/joint_cohort");
const input={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5}};
const report=scannerStudy(input);
assert.deepEqual(scannerStudy(JSON.parse(JSON.stringify(report.inputs))),report);
assert.equal(report.count,2000);
assert.deepEqual(report.weeks,[22,26,30]);
const {scannerModel,...params}=input;
const {model,reading,update}=jointCohortData({...params,...jointBatch(73,1),now:18,actualNoise:3,actualPersistence:.5});
const reportWeeks=[[26,22,22],[26,null,26]];
const delayed=scannerStudy({...input,reportWeeks});
const buckets=new Map();
for(const path of model.paths){
 const x=path[0].map(()=>reading(0)),z=path[1].map(()=>reading(0));
 for(const rho of [.8,0]){
   const scans=[input.anchor,{week:22,sizes:path[0].map((v,i)=>v+x[i])},
     {week:26,sizes:path[1].map((v,i)=>v+rho*x[i]+Math.sqrt(1-rho*rho)*z[i])}];
   const replay=update({...input,scans,now:26});
   const late=update({...input,now:26,partial:true,arrivals:[[18,18,18],...reportWeeks],
     scans:[scans[0],scans[1],{week:26,sizes:[scans[2].sizes[0],null,scans[2].sizes[2]]}]});
   for(const [m,pair] of replay.scannerScores.visits[1].readings.entries()){
     for(const kind of ["reading","size"]){
       const key=[rho,kind,m].join("/");
       if(!buckets.has(key))buckets.set(key,[]);
       const truth=kind==="reading"?scans[2].sizes[m]:path[2][m];
       const forecasts=kind==="reading"?[pair.independent,pair.scanner]:[replay.future[0].updated[m],replay.scannerForecast.future[0].updated[m]];
       const prior=late.scannerScores.visits[1].readings[m];
       const changed=kind==="reading"?[prior.independent,prior.scanner]:[late.future[0].updated[m],late.scannerForecast.future[0].updated[m]];
       buckets.get(key).push(forecasts.map(({mean,low,high},i)=>({
         timing:Math.abs(changed[i].mean-truth)-Math.abs(mean-truth),
         absolute:Math.abs(mean-truth),inside:Number(low<=truth&&truth<=high),
         interval:high-low+10*Math.max(0,low-truth,truth-high)
       })));
     }
   }
 }
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" vs "+b);
for(const world of report.worlds)for(const t of world.targets)for(const [m,stat] of t.metrics.entries()){
 const data=buckets.get([world.correlation,t.target,m].join("/"));
 const avg=f=>data.reduce((s,x)=>s+f(x),0)/data.length;
 for(const [j,k] of ["independent","scanner"].entries())for(const field of ["absolute","inside","interval"])
   near(stat[k][field],avg(x=>x[j][field]));
 const selected=delayed.worlds.find(w=>w.correlation===world.correlation).targets.find(row=>row.target===t.target).metrics[m];
 for(const [j,k] of ["independent","scanner"].entries()){
   const mean=avg(x=>x[j].timing);
   near(selected[k].immediateAbsolute,stat[k].absolute);
   near(selected[k].absolute,stat[k].absolute+mean);
   near(selected[k].timingChange,mean);
   near(selected[k].timingStandardError,Math.sqrt(avg(x=>(x[j].timing-mean)**2)/(data.length-1)));
   assert.equal(stat[k].timingChange,0);
 }
 const diff=x=>x[1].absolute-x[0].absolute;
 near(stat.change,avg(diff));
 near(stat.standardError,Math.sqrt(avg(x=>(diff(x)-stat.change)**2)/(data.length-1)));
 assert.equal(stat.closer,data.filter(x=>diff(x)<-1e-9).length);
}
for(const batch of [1,2,3,4,5]){
 const out=scannerStudy({...input,batch});
 console.log(batch,out.worlds.map(w=>w.targets[1].metrics.map(m=>m.change.toFixed(3))));
}
// Switching devices with half the shared variance in common should match
// using a single device with half the original shared variance.
const switched=scannerStudy({...input,scannerModel:{...scannerModel,scanners:[1,2]}});
const half=scannerStudy({...input,scannerModel:{...scannerModel,sharedError:.4}});
assert.equal(switched.worlds[0].correlation,.4);
for(const [i,w] of switched.worlds.entries())for(const [j,t] of w.targets.entries())for(const [k,a] of t.metrics.entries()){
 const b=half.worlds[i].targets[j].metrics[k];
 for(const field of ["closer","farther","tied","metric"])assert.equal(a[field],b[field]);
 for(const field of ["change","standardError"])near(a[field],b[field]);
 for(const key of ["scanner","independent"]){
   assert.equal(a[key].inside,b[key].inside);
   near(a[key].absolute,b[key].absolute);
   near(a[key].interval,b[key].interval);
 }
}
const zero=scannerStudy({...input,scannerModel:{...scannerModel,sharedError:0}});
for(const w of zero.worlds)for(const t of w.targets)for(const m of t.metrics)assert.equal(m.tied,2000);
assert.throws(()=>scannerStudy({...input,step:6,anchor:{...input.anchor,week:24}}),RangeError);
const schedule=(first,second)=>scannerStudy({...input,reportWeeks:[Array(3).fill(first),Array(3).fill(second)]}).worlds;
const early=schedule(25,26),onReview=schedule(26,26),missing=schedule(null,26);
assert.deepEqual(early,report.worlds);
assert.deepEqual(schedule(27,26),missing);
assert.deepEqual(schedule(null,null),schedule(40,40));
for(const [i,w] of onReview.entries()){
 assert.deepEqual(w.targets[0],missing[i].targets[0]);
 assert.deepEqual(w.targets[1],early[i].targets[1]);
 assert.notDeepEqual(w.targets[0],early[i].targets[0]);
 assert.notDeepEqual(w.targets[1],missing[i].targets[1]);
}
for(const invalid of [null,[],[[21,22,22],[26,26,26]],[[22,22,22],[26,26,41]],[[22,22,22],[26,26,25]]])
 assert.throws(()=>scannerStudy({...input,reportWeeks:invalid}),RangeError);
console.log("4000 immediate and 4000 partial replays, timing boundaries, five batches, identity and horizon checks passed");

// Independent queue oracle. Each report occupies an explicit place in line.
function ticketQueue({capacity,backlog,other,closed,partner,surge,outageWeeks},surgeStart=null,outageStart=null,rule=null,remaining=0,work=[]){
 const jobs=Array(backlog).fill(null),dates=Array(6).fill(null);
 let remote=partner?.backlog;
 for(let w=22;w<=40;w++){
   const extra=surgeStart!==null&&w>=surgeStart&&w<surgeStart+surge.duration?surge.extra:0;
   jobs.push(...Array(other+extra).fill(null));
   if(w===22)jobs.push(0,1,2);
   if(w===26)jobs.push(3,4,5);
   let slots=w<22+closed?0:capacity;
   if(partner){
     remote+=partner.other+(partner.shared?extra:0);
     if(outageStart===null||w<outageStart||w>=outageStart+outageWeeks)
     slots+=Math.min(partner.limit,Math.max(0,partner.capacity-remote));
     remote=Math.max(0,remote-partner.capacity);
   }
   for(const id of jobs.splice(0,slots))if(id!==null)dates[id]=w;
   const allowed=rule==="first"?w===outageStart:rule==="restored"?w===outageStart+outageWeeks:w>=outageStart;
   if(allowed&&w>=22+closed&&remaining&&jobs.length){
     const processed=jobs.splice(0,remaining);
     for(const id of processed)if(id!==null)dates[id]=w;
     work.push({week:w,extra:processed.length});
     remaining-=processed.length;
   }
 }
 return [dates.slice(0,3),dates.slice(3)];
}
const local={capacity:4,other:3,closed:0,backlog:6};
const spare={capacity:8,other:2,limit:6,backlog:0,shared:false};
const scenarios=[local,{...local,closed:4},{...local,capacity:0,partner:spare},
 {...local,closed:2,partner:{...spare,limit:2,backlog:14}},
 {...local,capacity:50,other:50,backlog:100}];
for(const hospital of scenarios){
 const result=scannerStudy({...input,hospital});
 const {bands,arrivals,minimumForFullHistory}=result.reporting;
 assert.deepEqual(arrivals.slice(1),ticketQueue(hospital));
 assert.deepEqual(scannerStudy(JSON.parse(JSON.stringify(result.inputs))),result);
 assert.deepEqual(bands.flatMap(b=>Array.from({length:b.through-b.from+1},(_,i)=>b.from+i)),
   Array.from({length:51},(_,i)=>i));
 let minimum=null;
 for(let capacity=0;capacity<=50;capacity++){
   const dates=ticketQueue({...hospital,capacity});
   const before=dates[0].filter(w=>w!==null&&w<26).length;
   const received=dates.flat().filter(w=>w!==null&&w<=26).length;
   if(before===3&&received===6)minimum??=capacity;
   const band=bands.find(b=>b.from<=capacity&&capacity<=b.through);
   assert.equal(band.before,before);
   assert.equal(band.received,received);
   assert.equal(band.pattern,dates.flat().map(w=>w===null||w>26?"-":w===26?"R":"E").join(""));
   if(capacity===hospital.capacity)assert.deepEqual(band.worlds,result.worlds);
   if(capacity===band.from||capacity===band.through)
     assert.deepEqual(band.worlds,scannerStudy({...input,reportWeeks:dates}).worlds);
 }
 assert.equal(minimumForFullHistory,minimum);
 console.log("Full history minimum",minimum,"bands",bands.length);
}
assert.throws(()=>scannerStudy({...input,hospital:local,reportWeeks}),RangeError);
assert.throws(()=>scannerStudy({...input,hospital:{...local,surge:{extra:2}}}),RangeError);
console.log("255 hospital schedules, band endpoints, partner, closure and replay passed");

const surge={extra:5,duration:2};
const linked={...local,capacity:6,partner:{...spare,other:4,limit:4,shared:true}};
const disrupted=[{...linked,surge,outageWeeks:2},{...linked,surge,outageWeeks:3,partner:{...linked.partner,shared:false}},
 {...linked,outageWeeks:1},{...local,surge},{...local,closed:4,surge}];
let checked=0;
for(const hospital of disrupted){
 const report=scannerStudy({...input,hospital});
 const d=report.reporting.disruptions;
 const starts=[22,23,24,25,26];
 const counts=Array(51).fill(0),patterns={};
 let index=0;
 for(const a of hospital.surge?starts:[null])for(const b of hospital.outageWeeks?starts:[null]){
   const row=d.scenarios[index++];
   assert.deepEqual([row.surgeStart,row.outageStart],[a,b]);
   for(let capacity=0;capacity<=50;capacity++){
     const dates=ticketQueue({...hospital,capacity},a,b);
     checked++;
     if(!dates[0].every(w=>w!==null&&w<26)||!dates[1].every(w=>w===26))counts[capacity]++;
     if(capacity!==hospital.capacity)continue;
     assert.deepEqual(row.arrivals.slice(1),dates);
     const key=dates.flat().map(w=>w===null||w>26?"-":w===26?"R":"E").join("");
     assert.equal(row.pattern,key);
     if(!patterns[key])assert.deepEqual(d.patterns[key].worlds,scannerStudy({...input,reportWeeks:dates}).worlds);
     patterns[key]=(patterns[key]??0)+1;
   }
 }
 assert.equal(index,d.scenarios.length);
 assert.deepEqual(patterns,Object.fromEntries(Object.entries(d.patterns).map(([k,p])=>[k,p.count])));
 assert.deepEqual(d.capacityCounts,counts);
 assert.equal(d.insufficient,counts[hospital.capacity]);
 assert.equal(d.minimumForAll,counts.includes(0)?counts.indexOf(0):null);
 assert.deepEqual(scannerStudy(JSON.parse(JSON.stringify(report.inputs))),report);
 console.log("Missed schedules",d.insufficient,index,"minimum",d.minimumForAll);
}
for(const settings of [{outageWeeks:2},{surge:null},{surge:{...surge,start:23}},{surge:{...surge,duration:0}}])
 assert.throws(()=>scannerStudy({...input,hospital:{...local,...settings}}),RangeError);
console.log(checked,"disrupted queue schedules matched");

const visibility=new Map();
let recoveryChecks=0;
for(const hospital of [{...linked,surge,outageWeeks:2,recoverySlots:50},
                       {...linked,closed:3,outageWeeks:1,recoverySlots:4},
                       {...linked,capacity:0,other:50,outageWeeks:8,recoverySlots:50}]){
 const result=scannerStudy({...input,hospital});
 const d=result.reporting.disruptions;
 assert.deepEqual(scannerStudy(JSON.parse(JSON.stringify(result.inputs))),result);
 for(const [rule,{rows,curve,minimumForAll}] of Object.entries(d.recovery.rules)){
   assert.equal(rows.length,d.scenarios.length);
   assert.equal(curve.length,hospital.recoverySlots+1);
   assert.equal(curve[0].missed,d.insufficient);
   let minimum=null;
   for(const [limit,point] of curve.entries()){
     let missed=0,early=0,late=0;
     const sums=[0,0,0];
     for(const [i,{surgeStart,outageStart}] of d.scenarios.entries()){
       const work=[];
       const dates=ticketQueue(hospital,surgeStart,outageStart,rule,limit,work);
       const pattern=dates.flat().map(w=>w===null||w>26?"-":w===26?"R":"E").join("");
       if(pattern!=="EEERRR")missed++;
       assert.ok(work.reduce((n,x)=>n+x.extra,0)<=limit);
       for(const x of work)if(x.week<=26)early+=x.extra;else late+=x.extra;
       if(!visibility.has(pattern))visibility.set(pattern,scannerStudy({...input,reportWeeks:dates}).worlds);
       const expected=visibility.get(pattern);
       for(const [m,v] of expected[0].targets[1].metrics.entries())sums[m]+=v.scanner.absolute;
       if(limit===hospital.recoverySlots){
         assert.deepEqual(rows[i],{surgeStart,outageStart,arrivals:[[18,18,18],...dates],pattern,work});
         assert.deepEqual(d.recovery.patterns[pattern],expected);
       }
       recoveryChecks++;
     }
     if(!missed)minimum??=limit;
     assert.equal(point.limit,limit);
     assert.equal(point.missed,missed);
     near(point.meanUsedByReview,early/rows.length);
     near(point.meanUsedAfterReview,late/rows.length);
     sums.forEach((v,m)=>near(point.errors[m],v/rows.length));
   }
   assert.equal(minimumForAll,minimum);
   if(hospital.surge){
     assert.equal(minimumForAll,rule==="flex"?13:null);
     assert.equal(curve[4].missed,{first:13,restored:17,flex:12}[rule]);
   }
 }
}
for(const recoverySlots of [0,51,1.5,null])
 assert.throws(()=>scannerStudy({...input,hospital:{...linked,outageWeeks:2,recoverySlots}}),RangeError);
assert.throws(()=>scannerStudy({...input,hospital:{...linked,recoverySlots:4}}),RangeError);
console.log(recoveryChecks,"recovery cases matched ticket replay, work and forecast errors");

const priceCase={...linked,surge,outageWeeks:2,recoverySlots:4};
const countTimely=dates=>dates[0].filter(w=>w!==null&&w<26).length+dates[1].filter(w=>w===26).length;
let pricedChecks=0;
for(const [credits,perSlot,premium] of [[0,1,1],[4,1,1],[7,2,1],[1,1,10],[100,10,10],[3,1,0]]){
 const hospital={...priceCase,pricing:{credits,perSlot,premium}};
 const report=scannerStudy({...input,hospital});
 assert.deepEqual(scannerStudy(JSON.parse(JSON.stringify(report.inputs))),report);
 const d=report.reporting.disruptions;
 for(const [rule,{priced:p,curve}] of Object.entries(d.recovery.rules)){
   const price=perSlot+(rule==="flex"?premium:0);
   let booked=0;
   while(booked<hospital.recoverySlots&&(booked+1)*price<=credits)booked++;
   const cost=price*booked;
   assert.deepEqual([p.price,p.booked,p.cost,p.unspent],[price,booked,cost,credits-cost]);
   assert.deepEqual(p.point,curve[booked]);
   assert.equal(p.rows.length,25);
   let gain=0,unused=0,missed=0,timely=0;
   const sums=[0,0,0],misses=Array(booked+1).fill(0);
   for(const [i,{surgeStart:a,outageStart:b}] of d.scenarios.entries()){
     const work=[];
     const dates=ticketQueue(hospital,a,b,rule,booked,work);
     const row=p.rows[i];
     assert.deepEqual([row.surgeStart,row.outageStart,row.arrivals.slice(1),row.work],[a,b,dates,work]);
     unused+=booked-work.reduce((n,w)=>n+w.extra,0);
     const received=countTimely(dates);
     timely+=received;
     gain+=received-countTimely(ticketQueue(hospital,a,b));
     if(received<6)missed++;
     for(let j=0;j<=booked;j++)if(countTimely(ticketQueue(hospital,a,b,rule,j))<6)misses[j]++;
     const key=dates.flat().map(w=>w===null||w>26?"-":w===26?"R":"E").join("");
     assert.equal(row.pattern,key);
     assert.deepEqual(d.recovery.patterns[key],visibility.get(key));
     visibility.get(key)[0].targets[1].metrics.forEach((v,m)=>sums[m]+=v.scanner.absolute);
     pricedChecks++;
   }
   assert.equal(p.point.timely,timely);
   assert.equal(p.point.missed,missed);
   assert.equal(p.meanUnused,unused/25);
   assert.equal(p.meanTimelyGain,gain/25);
   assert.equal(p.gainPerCredit,cost?gain/(25*cost):null);
   assert.equal(p.leastCostForMisses,price*misses.findIndex(n=>n<=missed));
   sums.forEach((v,m)=>near(p.point.errors[m],v/25));
 }
}
const fees={credits:4,perSlot:1,premium:1};
for(const pricing of [null,{}, {...fees,credits:-1},{...fees,credits:101},{...fees,perSlot:0},
 {...fees,perSlot:11},{...fees,premium:-1},{...fees,premium:11},{...fees,credits:.5}])
 assert.throws(()=>scannerStudy({...input,hospital:{...priceCase,pricing}}),RangeError);
assert.throws(()=>scannerStudy({...input,hospital:{...linked,pricing:fees}}),RangeError);
console.log(pricedChecks,"priced schedules matched work, spending, reports and forecast errors");
