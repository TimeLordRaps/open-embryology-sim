"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {resourceStudy}=require("../src/resource_study");
const opts={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false,changedSites:1};
const settings={signal:"noise",lag:1,first:1,sites:3,start:3,duration:4,extra:8,variation:6,slots:12,packs:8};
const seq=periodStudy(opts);
const run=(s={},sequence=seq)=>resourceStudy(sequence,{...settings,...s}).methods;
const grid=m=>m.rounds.map(r=>r.hospitals.map(h=>h.demand));
const original=run();
const reference=grid(original.queue);
assert.notDeepEqual(reference,grid(run({demandSeed:43}).queue));
for(const [share,key] of [[0,"adaptive"],[100,"queue"]]){
 const m=run({queueShare:share});
 assert.deepEqual(m.hybrid.totals,m[key].totals);
 assert.deepEqual(m.hybrid.access,m[key].access);
 for(const [t,r] of m.hybrid.rounds.entries())
   for(const [i,h] of r.hospitals.entries())
     for(const field of ["capacity","fresh","onTime","waiting"])assert.equal(h[field],m[key].rounds[t].hospitals[i][field]);
}
for(const [packs,slots] of [[0,0],[1,7],[7,1],[20,3]])for(const lag of [1,2,3]){
 for(const m of Object.values(run({packs,slots,lag}))){
   assert.deepEqual(grid(m),reference);
   assert.equal(m.worstRate,Math.min(...m.access.map(a=>a.onTime/a.demand)));
   assert.equal(m.access.reduce((n,a)=>n+a.onTime,0),m.totals.onTime);
   for(const r of m.rounds){
     assert.equal(r.hospitals.reduce((s,h)=>s+h.fresh,0),192+packs);
     assert.equal(r.hospitals.reduce((s,h)=>s+h.capacity,0),192+slots);
     for(const h of r.hospitals){
       const active=h.site<=3&&r.period>=3;
       assert.ok(active?h.demand>=14&&h.demand<=26:h.demand===12);
     }
   }
 }
}
// Force distinct eligibility at period 4. Prior waiting lists come from
// site 1 alone, while only site 2 has an adaptive signal.
const forced=structuredClone(seq);
for(const [i,s] of forced.rounds[2].adaptive.entries())s.noise.status=i===2?"Flagged":"No flag";
const mix=run({sites:1,variation:0,queueShare:75},forced).hybrid.rounds[3];
assert.deepEqual(mix.hospitals.slice(0,2).map(h=>[h.capacity,h.fresh]),[[21,18],[15,14]]);
const late=run({signal:"growth"},periodStudy({...opts,late:true}));
assert.deepEqual(late.hybrid.totals,late.queue.totals);
for(const bad of [{variation:9},{queueShare:101},{demandSeed:-1},{variation:1.2}])assert.throws(()=>run(bad),RangeError);
console.log("Paired workloads, hybrid extremes and splits, late signals and site access passed");
if(process.argv.includes("--repeat")){
 const totals={};
 for(let seed=60000;seed<60128;seed++){
   const sequence=periodStudy({...opts,seed});
   for(const first of [1,2])for(const queueShare of [0,25,50,75,100]){
     const {totals:t,worstRate}=run({first,queueShare,demandSeed:seed+1000},sequence).hybrid;
     const row=totals[first+"-"+queueShare]??=[0,0,0,0];
     [t.onTime,t.missed,t.pending,100*worstRate].forEach((x,i)=>row[i]+=x/128);
   }
 }
 for(const [k,row] of Object.entries(totals))console.log(k,row.map(x=>x.toFixed(2)).join(" "));
}
