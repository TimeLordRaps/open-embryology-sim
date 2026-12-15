"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {resourceStudy}=require("../src/resource_study");
const opts={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false,changedSites:1};
const config={signal:"noise",lag:1,first:1,sites:1,start:3,duration:4,extra:8,slots:8,packs:8};
const seq=periodStudy(opts);
const run=(settings={},s=seq)=>resourceStudy(s,{...config,...settings}).methods;
const methods=run();
for(const [slots,packs] of [[0,0],[0,29],[13,2],[2,71],[8,8]])for(const lag of [1,2,3]){
 const cases=run({slots,packs,lag,first:16,sites:2});
 for(const [name,{totals:t,rounds}] of Object.entries(cases)){
   assert.equal(t.demand,16*6*12+64);
   assert.equal(t.demand,t.onTime+t.late+t.missed+t.pending);
   assert.equal(t.onTime+t.late+t.expired+t.remaining,6*(192+packs));
   assert.equal(t.onTime+t.late+t.unusedSlots,6*(192+slots));
   const inventory=Array.from({length:16},()=>[]);
   for(const r of rounds){
     assert.equal(r.hospitals.reduce((s,h)=>s+h.capacity,0),192+slots);
     assert.equal(r.hospitals.reduce((s,h)=>s+h.fresh,0),192+packs);
     for(const [i,h] of r.hospitals.entries()){
       const due=rounds[r.period-2]?.hospitals[i].waiting??0;
       assert.equal(h.due,due);
       assert.equal(h.demand,r.period>=3&&[0,15].includes(i)?20:12);
       const stock=inventory[i];
       assert.equal(stock.length,h.carry);
       stock.push(...Array(h.fresh).fill(r.period));
       let served=0;
       while(stock.length&&served<h.capacity&&served<due+h.demand){stock.shift();served++;}
       assert.equal(h.late,Math.min(served,due));
       assert.equal(h.onTime,served-h.late);
       assert.equal(h.expired,stock.filter(p=>p<r.period).length);
       inventory[i]=stock.filter(p=>p===r.period);
       assert.equal(h.remaining,inventory[i].length);
       if(r.period<=lag||name==="rotate")assert.equal(h.priority,false);
       else if(name==="queue")assert.equal(h.priority,rounds[r.period-lag-1].hospitals[i].waiting>0);
       else if(name==="target"){
         assert.equal(h.queued,rounds[r.period-lag-1].hospitals[i].waiting>0);
         assert.equal(h.priority,h.queued||h.reserved>0);
         assert.ok(h.reserved<=Math.min(h.fresh,h.capacity)-12);
       }
       else if(name==="hybrid"){
         assert.equal(h.queued,rounds[r.period-lag-1].hospitals[i].waiting>0);
         assert.equal(h.flagged,seq.rounds[r.period-lag-1].adaptive[i+1].noise.status==="Flagged");
         assert.equal(h.priority,h.queued||h.flagged);
       }
       else assert.equal(h.priority,seq.rounds[r.period-lag-1][name][i+1].noise.status==="Flagged");
     }
   }
 }
}
const blind=structuredClone(seq);
delete blind.timing;
for(const r of blind.rounds)delete r.changedSites;
blind.rounds[5]=null;
assert.deepEqual(run({},blind),methods);
const late=run({signal:"growth"},periodStudy({...opts,late:true}));
assert.deepEqual(late.adaptive.totals,late.rotate.totals);
for(const invalid of [{lag:0},{duration:5},{first:17},{slots:2.2},{signal:"other"}])
 assert.throws(()=>run(invalid),RangeError);
console.log("Equal budgets, queue age, pack expiry, source timing, unknown signals and hidden labels passed");
if(process.argv.includes("--repeat")){
 const summaries={};
 for(let seed=50000;seed<50128;seed++){
   const sequence=periodStudy({...opts,seed});
   for(const [first,lag] of [[1,1],[1,2],[2,1]]){
     const row=summaries[first+"-"+lag]??={};
     for(const [name,m] of Object.entries(run({first,lag},sequence))){
       const t=row[name]??=[0,0,0,0];
       for(const [i,k] of ["onTime","late","missed","pending"].entries())t[i]+=m.totals[k]/128;
     }
   }
 }
 console.log(JSON.stringify(summaries));
}
