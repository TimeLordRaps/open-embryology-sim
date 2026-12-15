"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {resourceStudy,recoveryStudy,queueRecovery,replayLocal}=require("../src/resource_study");
const seq=periodStudy({metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false});
const settings={signal:"noise",lag:1,first:1,sites:3,start:3,duration:4,extra:8,variation:6,slots:12,packs:8};
const base=resourceStudy(seq,settings);
const search={...base,required:90,selected:[{slots:24,packs:24},{slots:24,packs:28}]};
function run(options={}){
 const g=recoveryStudy(seq,search,{sites:2,slotLoss:50,packLoss:50,seed:42,...options});
 let r;
 do{r=g.next()}while(!r.done);
 return r.value;
}
const report=run();
assert.deepEqual(report,run());
assert.throws(()=>run({sites:17}),RangeError);
assert.throws(()=>run({packLoss:-1}),RangeError);
const noLoss=run({packLoss:0,slotLoss:0});
for(const x of noLoss.results){
 assert.equal(x.unaffected,256);
 assert.equal(x.both,x.normal);
 assert.equal(x.moreMissed,0);
}
const full=run({sites:16,packLoss:100,slotLoss:100});
for(const [j,e] of full.scenarios.entries()){
 const t=full.results[0].trials[j];
 assert.equal(t.lostSlots,216*(e.end-e.start+1));
 assert.equal(t.lostPacks,t.lostSlots);
}
for(const [i,row] of report.results.entries()){
 assert.equal(row.recovered+row.unaffected+row.unresolved,256);
 assert.equal(row.both,147);
 assert.equal(row.unresolved,256);
 assert.equal(row.moreMissed,29);
 for(const [j,t] of row.trials.entries()){
   const {event,normal,shock}=replayLocal(seq,report,i,j);
   assert.equal(new Set(event.sites).size,2);
   assert.ok(event.start>=2&&event.start<=4&&[0,1].includes(event.end-event.start));
   let lostSlots=0,lostPacks=0;
   for(const [k,r] of shock.rounds.entries()){
     let slots=0,packs=0;
     for(const [h,b] of r.hospitals.entries()){
       const a=normal.rounds[k].hospitals[h];
       assert.equal(a.demand,b.demand);
       const hit=r.period>=event.start&&r.period<=event.end&&event.sites.includes(h+1);
       const booked=b.capacity+b.lostSlots,delivered=b.fresh+b.lostPacks;
       if(r.period<=event.start){
         assert.equal(a.capacity,booked);
         assert.equal(a.fresh,delivered);
       }
       assert.equal(b.capacity,hit?Math.floor(booked/2):booked);
       assert.equal(b.fresh,hit?Math.floor(delivered/2):delivered);
       assert.equal(b.carry,shock.rounds[k-1]?.hospitals[h].remaining??0);
       assert.equal(b.due,shock.rounds[k-1]?.hospitals[h].waiting??0);
       assert.equal(b.demand+b.due,b.onTime+b.late+b.waiting+b.missed);
       assert.equal(b.carry+b.fresh,b.remaining+b.expired+b.onTime+b.late);
       assert.equal(b.capacity,b.onTime+b.late+b.unusedSlots);
       lostSlots+=b.lostSlots;lostPacks+=b.lostPacks;slots+=booked;packs+=delivered;
     }
     assert.equal(slots,216);assert.equal(packs,192+row.packs);
   }
   assert.equal(t.lostSlots,lostSlots);assert.equal(t.lostPacks,lostPacks);
   assert.equal(t.missedChange,shock.totals.missed-normal.totals.missed);
   assert.equal(t.shockPass,shock.below.length===0);
 }
 console.log(row.packs,row.moreMissed,row.excessByPeriod,row.trials.reduce((a,b)=>a+b.missedChange,0));
}
const [a,b]=report.results;
assert.deepEqual(a.trials.map(t=>t.normalPass&&t.shockPass),b.trials.map(t=>t.normalPass&&t.shockPass));
const fixture=xs=>({rounds:xs.map(waiting=>({hospitals:[{waiting}]})),totals:{missed:0}});
const compare=xs=>queueRecovery(fixture([0,0,0,0,0,0]),fixture(xs),3);
assert.equal(compare([0,1,0,0,1,0]).periods,3);
assert.equal(compare([0,1,0,0,0,1]).status,"unresolved");
assert.equal(compare([0,1,0,0,0,0]).periods,1);
console.log("Matched local events, conservation, recovery and recurrence checks passed");

for(const invalid of [{limit:-1},{limit:501},{buffer:1.5},{buffer:null},{repeat:1}]){
 assert.throws(()=>run(invalid),RangeError);
}
const disabled=run({limit:0});
const guarded=run({buffer:2});
const repeat=run({buffer:2,repeat:true});
assert.deepEqual(guarded.scenarios,report.scenarios);
assert.equal(repeat.scenarios[0].demandSeed,92000);
assert.equal(new Set([...repeat.scenarios,...report.scenarios].map(t=>t.demandSeed)).size,512);
assert.notDeepEqual(repeat.scenarios.map(t=>t.sites),report.scenarios.map(t=>t.sites));
for(const [sample,passes,worse] of [[report,148,39],[guarded,148,13],[repeat,142,10]]){
 const row=sample.results[0];
 assert.equal(row.adaptive.both,passes);
 assert.equal(row.adaptive.worseSites,worse);
 assert.equal(row.both+row.adaptive.gained-row.adaptive.lost,passes);
}
function audit(sample){
 const {limit,buffer}=sample.controls;
 const {lag}=sample.settings;
 for(const [j,event] of sample.scenarios.entries()){
   const {normal,shock,adaptive}=replayLocal(seq,sample,0,j);
   const result=sample.results[0].trials[j].adaptive;
   if(!limit||!event.slotLoss&&!event.packLoss){
     assert.equal(result.moved,0);
     assert.deepEqual(adaptive.totals,shock.totals);
   }
   let moved=0;
   for(const [k,r] of adaptive.rounds.entries()){
     const source=adaptive.rounds[k-lag];
     const sum=fn=>r.hospitals.reduce((v,h)=>v+fn(h),0);
     const out=sum(h=>Math.max(0,-(h.redirected??0)));
     assert.equal(sum(h=>h.redirected??0),0);
     assert.equal(sum(h=>h.capacity+h.lostSlots),216);
     assert.equal(sum(h=>h.fresh+h.lostPacks),216);
     assert(out<=limit);
     moved+=out;
     if(k+1<event.start+lag)assert.equal(out,0);
     for(const [i,h] of r.hospitals.entries()){
       const pairs=Math.min(h.capacity+h.lostSlots,h.fresh+h.lostPacks)-12;
       assert(pairs>=h.reserved);
       assert.equal(h.demand,normal.rounds[k].hospitals[i].demand);
       if(!h.redirected)continue;
       const old=source.hospitals[i],projected=old.waiting+old.demand-12;
       if(h.redirected<0)assert(pairs>=projected+buffer);
       else assert(pairs<=projected);
     }
   }
   assert.equal(result.moved,moved);
   assert.equal(result.pass,!adaptive.shortfall);
   assert.equal(result.missedDelta,adaptive.totals.missed-shock.totals.missed);
   assert.equal(result.pendingDelta,adaptive.totals.pending-shock.totals.pending);
   assert.deepEqual(result.worseSites,adaptive.access.filter((h,i)=>h.onTime<shock.access[i].onTime).map(h=>h.site));
 }
}
for(const sample of [disabled,noLoss,report,guarded,repeat])audit(sample);
search.settings.lag=2;
const delayed=run();
assert.equal(delayed.results[0].adaptive.moreMisses,2);
audit(delayed);
search.settings.lag=3;
audit(run({limit:1}));
console.log("Redistribution budgets, timing, donor protection, repeat sample and access regressions passed");

for(const invalid of [{travel:-1},{travel:7},{travel:1.5},{travel:null},{cutoffGuard:1}]){
 assert.throws(()=>run(invalid),RangeError);
}
search.settings.lag=1;
function checkTransit(sample){
 const {travel,cutoffGuard}=sample.controls;
 const row=sample.results[0];
 let sent=0,outstanding=0;
 for(const [j,event] of sample.scenarios.entries()){
   const {normal,adaptive,delayed,shock}=replayLocal(seq,sample,0,j);
   if(!travel)assert.deepEqual(delayed,adaptive);
   if(travel===6&&cutoffGuard)assert.deepEqual(delayed.totals,shock.totals);
   const trial=row.trials[j].delayed;
   let stock=0;
   for(const [k,r] of delayed.rounds.entries()){
     let departed=0,received=0,slots=0,packs=0;
     for(const [i,h] of r.hospitals.entries()){
       const positive=x=>Math.max(0,x?.redirected??0);
       const expected=positive(delayed.rounds[k-travel]?.hospitals[i]);
       assert.equal(h.received,expected);
       assert.equal(h.demand,normal.rounds[k].hospitals[i].demand);
       if(cutoffGuard&&k+travel>=6)assert.equal(h.redirected,0);
       let inFlight=0;
       for(let t=Math.max(0,k-travel+1);t<=k;t++)inFlight+=positive(delayed.rounds[t].hospitals[i]);
       assert.equal(h.inTransit,inFlight);
       departed+=positive(h);received+=expected;
       slots+=h.capacity+h.lostSlots;packs+=h.fresh+h.lostPacks;
       assert.equal(h.fresh+h.carry,h.remaining+h.expired+h.onTime+h.late);
       assert.equal(h.capacity,h.unusedSlots+h.onTime+h.late);
       assert.equal(h.demand+h.due,h.missed+h.waiting+h.onTime+h.late);
       assert.equal(h.carry,delayed.rounds[k-1]?.hospitals[i].remaining??0);
     }
     sent+=departed;
     stock+=departed-received;
     assert.equal(slots+departed-received,216);
     assert.equal(packs+departed-received,216);
   }
   assert.equal(trial.inTransit,stock);
   outstanding+=stock;
   assert.equal(trial.pass,!delayed.shortfall);
   assert.equal(trial.pendingDelta,delayed.totals.pending-shock.totals.pending);
   assert.equal(trial.missedDelta,delayed.totals.missed-shock.totals.missed);
 }
 assert.equal(row.delayed.transitPairs,outstanding);
 assert.equal(row.delayed.sentPairs,sent);
 assert.equal(row.delayed.both,row.adaptive.both+row.delayed.gainedVsImmediate-row.delayed.lostVsImmediate);
 if(cutoffGuard)assert.equal(outstanding,0);
}
for(const travel of [0,1,2,6]){
 for(const cutoffGuard of [false,true])checkTransit(run({travel,cutoffGuard}));
}
for(const [repeat,passes,transit,more,kept] of [[false,147,158,20,5],[true,142,133,10,1]]){
 const d=run({repeat}).results[0].delayed;
 assert.deepEqual([d.both,d.transitPairs,d.morePending],[passes,transit,more]);
 const guard=run({repeat,cutoffGuard:true}).results[0].delayed;
 assert.deepEqual([guard.both,guard.transitPairs,guard.morePending],[passes,0,kept]);
}
console.log("Transfer arrivals, balances, matched outcomes and cutoff decisions passed");

// Reconstruct the pre-transfer plan from booked counts and actual arrivals.
// Check the dispatcher's scheduled assignments independently of queue reports.
function auditIncoming(sample){
 const {travel,limit,buffer,cutoffGuard}=sample.controls;
 const {lag}=sample.settings;
 const row=sample.results[0];
 for(const [j,trial] of row.trials.entries()){
   const {delayed,aware}=replayLocal(seq,sample,0,j);
   let first=null;
   if(!travel||!limit)assert.deepEqual(aware,delayed);
   const pending=Array(16).fill(0);
   for(const [k,r] of aware.rounds.entries()){
     const source=aware.rounds[k-lag];
     const active=source&&aware.rounds.slice(0,k-lag+1).some(x=>x.hospitals.some(h=>h.lostSlots||h.lostPacks));
     const enabled=active&&limit&&travel&&(!cutoffGuard||k+travel<6);
     let slots=0,packs=0,net=0;
     const sites=[];
     for(const [i,h] of r.hospitals.entries()){
       const d=h.redirected??0,received=h.received??0;
       const planSlots=h.capacity+h.lostSlots-received-Math.min(0,d)-12;
       const planPacks=h.fresh+h.lostPacks-received-Math.min(0,d)-12;
       slots+=planSlots;packs+=planPacks;net+=d;
       const plan=Math.min(planSlots,planPacks);
       const prior=source?.hospitals[i];
       const shortage=prior?prior.waiting+prior.demand-12-plan:0;
       const credit=enabled?Math.min(prior.waiting,pending[i],Math.max(0,shortage)):0;
       assert.equal(h.inboundCredit??0,credit);
       if(d>0)assert(d<=shortage-credit);
       if(d<0){
         assert(-d<=-shortage-buffer);
         assert(plan+d>=h.reserved);
       }
       pending[i]+=Math.max(0,d)-received;
       assert.equal(h.inTransit??0,pending[i]);
       const before=delayed.rounds[k].hospitals[i].redirected??0;
       if(before!==d||credit)sites.push({site:i+1,before,after:d,credit});
     }
     assert.equal(slots,row.slots);assert.equal(packs,row.packs);assert.equal(net,0);
     if(!first&&sites.some(h=>h.before!==h.after)){
       assert(sites.some(h=>h.credit>0));
       first={period:k+1,source:k-lag+1,sites};
     }
   }
   assert.deepEqual(trial.aware.firstChange,first);
   assert.equal(trial.aware.pass,!aware.shortfall);
   assert.deepEqual(trial.aware.worseVsDelayed,aware.access.filter((h,i)=>h.onTime<delayed.access[i].onTime).map(h=>h.site));
 }
}
search.selected=[{slots:24,packs:24}];
for(const options of [{},{repeat:true},{travel:0},{limit:0},{travel:2,cutoffGuard:true},{travel:6}]){
 const sample=run(options);
 auditIncoming(sample);
 if(!Object.keys(options).length){
   const a=sample.results[0].aware;
   assert.deepEqual([a.credited,a.changed,a.both,a.sentPairs],[66,1,147,376]);
 }
}
search.selected=[{slots:36,packs:36}];
for(const repeat of [false,true]){
 const sample=run({repeat});
 auditIncoming(sample);
 const a=sample.results[0].aware;
 assert.deepEqual([a.changed,a.sentPairs,a.betterVsDelayed,a.worseVsDelayed],repeat?[42,2485,13,15]:[35,2560,16,13]);
}
search.settings.lag=2;
search.selected=[{slots:36,packs:40}];
auditIncoming(run({buffer:2,travel:2}));
console.log("Inbound dispatch timing, donor bounds, divergence traces and paired service changes passed");

for(const [lag,travel] of [[1,1],[1,2],[2,1],[3,3]]){
 search.settings.lag=lag;
 const sample=run({travel});
 for(const [j,t] of sample.results[0].trials.entries()){
   const {deadline,aware,delayed}=replayLocal(seq,sample,0,j);
   if(lag>1)assert.deepEqual(deadline.totals,delayed.totals);
   if(travel===1&&lag===1)assert.deepEqual(deadline,aware);
   for(const [k,r] of deadline.rounds.entries())for(const [i,h] of r.hospitals.entries()){
     const scheduled=Math.max(0,deadline.rounds[k-travel]?.hospitals[i].redirected??0);
     const old=deadline.rounds[k-lag]?.hospitals[i];
     const plan=Math.min(h.capacity+h.lostSlots,h.fresh+h.lostPacks)-scheduled-Math.min(0,h.redirected);
     const eligible=lag===1&&old?Math.min(scheduled,old.waiting,Math.max(0,old.waiting+old.demand-plan)):0;
     assert.equal(h.inboundCredit,eligible);
   }
   assert.equal(t.deadline.pass,!deadline.shortfall);
 }
}
console.log("Deadline, same-period arrivals and stale report checks passed");
