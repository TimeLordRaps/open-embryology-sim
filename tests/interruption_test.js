"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {resourceStudy,disruptionSearch}=require("../src/resource_study");
const seq=periodStudy({metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false});
const base={signal:"noise",lag:1,first:1,sites:3,start:3,duration:4,extra:8,variation:6,slots:12,packs:8};
const outage={start:4,duration:1,slotLoss:0,packLoss:50};
const prices={slotCost:3,packCost:1};
function run(settings=base,costs=prices,shock=outage){
 const g=disruptionSearch(seq,settings,4,90,costs,shock);
 let r;
 do{r=g.next();}while(!r.done);
 return r.value;
}
const result=run();
assert.equal(result.grid.length,81);
assert.deepEqual(result.selected.filter(r=>r.lowestCost).map(r=>[r.slots,r.packs,r.cost,r.validation.both]),[[24,28,600,478]]);
for(const r of result.grid){
 assert.equal(r.cost,6*(3*r.slots+r.packs));
 if(r.cost<600)assert.ok(!r.screen.meets);
}
for(const row of result.selected){
 const outcomes=[0,0,0,0];
 for(let i=0;i<512;i++){
   const input={...base,slots:row.slots,packs:row.packs,demandSeed:80000+i};
   const full=resourceStudy(seq,input).methods.target;
   const hit=resourceStudy(seq,{...input,outage}).methods.target;
   const ok=m=>m.access.every(h=>h.onTime*100>=h.demand*60);
   outcomes[(ok(full)?0:2)+(ok(hit)?0:1)]++;
   assert.equal(full.totals.demand,hit.totals.demand);
 }
 const v=row.validation;
 assert.deepEqual(outcomes,[v.both,v.normalOnly,v.disruptedOnly,v.neither]);
}
for(const slotLoss of [0,33,100])for(const packLoss of [0,75,100]){
 const s={...base,slots:13,packs:9,outage:{...outage,slotLoss,packLoss,duration:2}};
 const d=resourceStudy(seq,s);
 for(const [key,m] of Object.entries(d.methods)){
   const normal=resourceStudy(seq,{...s,outage:null}).methods[key];
   assert.deepEqual(m.rounds.slice(0,3),normal.rounds.slice(0,3));
   for(const r of m.rounds){
     const loss=r.period===4||r.period===5;
     const amount=(n,x)=>loss?Math.floor(n*(100-x)/100):n;
     assert.equal(r.hospitals.reduce((a,h)=>a+h.capacity,0),192+amount(13,slotLoss));
     assert.equal(r.hospitals.reduce((a,h)=>a+h.fresh,0),192+amount(9,packLoss));
   }
   const t=m.totals;
   assert.equal(t.onTime+t.late+t.remaining+t.expired,d.available.reduce((a,x)=>a+x.packs+192,0));
   if(!slotLoss&&!packLoss)assert.deepEqual(m,normal);
 }
}
assert.throws(()=>run(base,{...prices,slotCost:0}),RangeError);
assert.throws(()=>run(base,prices,{...outage,duration:4}),RangeError);
const fixed=run({...base,variation:0,target:0});
assert.equal(fixed.selected.length,1);
assert.equal(fixed.selected[0].validation,null);
console.log("All 512 paired draws per candidate replayed, budget selection, outage bounds, carryover and restoration passed");
