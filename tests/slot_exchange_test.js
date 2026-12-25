"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies,slotChoices,exchangeSlots,replayExchange}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
const base={step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,batch:1,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,
 hospital:{capacity:6,backlog:6,other:3,closed:0}};
const r=sharedPregnancies(base),snapshot=JSON.stringify(r);
const request={queue:0,selected:1,review:26,metric:0,visit:0,persistence:-.8,correlation:0};
const choices=slotChoices(r,request);
assert.deepEqual(choices.map(v=>[v.ticket,v.peer,v.from,v.to]),[[3,0,5,4],[4,0,5,4],[5,0,5,4]]);
const options={...request,ticket:3,peer:0};
const result=exchangeSlots(r,options);
assert.equal(JSON.stringify(r),snapshot);
assert.deepEqual(replayExchange(JSON.parse(JSON.stringify(result.inputs))),result);
assert.deepEqual(result.cases.map(c=>[c.name,c.review,c.before,c.after]),[["Clover",26,27,26],["Aster",28,28,29]]);
for(const invalid of [{selected:0},{peer:1},{ticket:0},{ticket:6},{review:27},{queue:1},{queue:4},{review:25},{review:30},{visit:2}])
 assert.throws(()=>exchangeSlots(r,{...options,...invalid}),RangeError);
function check(report,options){
 const schedule=report.schedules[options.queue],result=exchangeSlots(report,options);
 const tickets=structuredClone(schedule.tickets);
 const a=tickets.find(t=>t.i===options.selected&&t.visit*3+t.m===options.ticket);
 const b=tickets.find(t=>t.i===options.peer&&t.visit*3+t.m===options.ticket);
 assert.equal(a.submitted,b.submitted);
 [a.rank,b.rank]=[b.rank,a.rank];
 const slots=schedule.ledger.flatMap(w=>Array(w.completed).fill(w.week));
 for(const t of tickets)t.released=slots[t.rank-1]??null;
 assert.deepEqual(result.tickets,tickets);
 for(const c of result.cases){
   const study=schedule.results[c.index].study;
   const dates=structuredClone(study.inputs.reportWeeks);
   dates[Math.floor(options.ticket/3)][options.ticket%3]=c.after;
   const alternate=scannerStudy({...study.inputs,reportWeeks:dates});
   for(const [key,run] of [["original",study],["exchanged",alternate]]){
     const stat=run.example.revisions.findLast(v=>v.week<=c.review).metrics[options.metric];
     const branch=stat.growth.find(g=>g.after===study.weeks[options.visit]&&g.persistence===options.persistence);
     const pair=branch.combined.find(p=>p.correlation===options.correlation);
     assert.equal(c[key].covered,pair.covered);
     assert.ok(Math.abs(c[key].absolute-pair.absolute)<1e-8);
     assert.equal(c[key].covered,c.paths.filter(p=>p[key].inside).length);
   }
   assert.equal(c.exchanged.covered,c.original.covered+c.recovered-c.lost);
 }
}
for(const queue of [0,1,2,3]){
 for(const selected of [0,1]){
   const review=r.people[selected].first+4;
   const setup={...request,queue,selected,review};
   for(const candidate of slotChoices(r,setup))check(r,{...setup,...candidate});
 }
}
const empty=sharedPregnancies({...base,hospital:{...base.hospital,capacity:0}});
assert.deepEqual(slotChoices(empty,request),[]);
const staggered=sharedPregnancies({...base,offset:1});
assert.deepEqual(slotChoices(staggered,{...request,review:26}),[]);
const assisted=sharedPregnancies({...base,hospital:{...base.hospital,capacity:5,closed:1,
 partner:{capacity:3,backlog:0,other:2,limit:1,shared:true}}});
assert.equal(assisted.schedules[0].ledger[0].local,0);
assert.equal(assisted.schedules[0].ledger[0].help,1);
const partnerCase={...options,review:27,ticket:4,metric:2,visit:1,persistence:.8,correlation:.75};
assert.deepEqual(slotChoices(assisted,partnerCase).map(v=>v.ticket),[4,5]);
check(assisted,partnerCase);
const varied=sharedPregnancies({...base,pairs:4,profiles:"varied"});
const delayed={...options,queue:1,selected:0,review:27};
const choices8=slotChoices(varied,delayed);
assert.ok(choices8.length>0);
check(varied,{...delayed,...choices8[0]});
const changed=exchangeSlots(varied,{...delayed,...choices8[0]});
assert.deepEqual(changed.ledger,varied.schedules[1].ledger);
assert.equal(changed.tickets.filter((t,j)=>t.rank!==varied.schedules[1].tickets[j].rank).length,2);
assert.equal(changed.tickets.filter((t,j)=>t.released!==varied.schedules[1].tickets[j].released).length,2);
console.log("Slot conservation, both case forecasts, replay and unavailable exchanges passed");

// Hold the forecast, capacity and ranks fixed across four generated worlds.
// Record the observed directions as a synthetic regression fixture only.
for(const batch of [1,2,3,4,5]){
 const scenario=sharedPregnancies({...base,batch,persistence:.8,scannerModel:{...base.scannerModel,sharedError:.75}});
 const matched=exchangeSlots(scenario,{...options,persistence:.8,correlation:.75});
 const reversed=exchangeSlots(scenario,options);
 assert.deepEqual(matched.ledger,reversed.ledger);
 assert.deepEqual(matched.tickets,reversed.tickets);
 const change=run=>run.cases.map(c=>c.exchanged.absolute-c.original.absolute);
 const scannerOnly=exchangeSlots(scenario,{...options,persistence:.8});
 const growthOnly=exchangeSlots(scenario,{...options,correlation:.75});
 for(const run of [scannerOnly,growthOnly]){
   assert.deepEqual(run.ledger,matched.ledger);
   assert.deepEqual(run.tickets,matched.tickets);
 }
 const first=change(matched),second=change(reversed);
 for(const run of [matched,scannerOnly])assert.deepEqual(change(run).map(Math.sign),[-1,1]);
 for(const run of [growthOnly,reversed])assert.deepEqual(change(run).map(Math.sign),[1,-1]);
 console.log("Batch",batch,"mean absolute error changes in millimetres, Clover then Aster",
   {matched:first,scannerOnly:change(scannerOnly),growthOnly:change(growthOnly),changed:second});
}
