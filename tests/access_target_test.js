"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {resourceStudy}=require("../src/resource_study");
const opts={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false,changedSites:1};
const settings={signal:"noise",lag:1,first:1,sites:3,start:3,duration:4,extra:8,variation:6,slots:12,packs:8};
const seq=periodStudy(opts);
const run=s=>resourceStudy(seq,{...settings,...s}).methods;
for(const target of [0,40,60,80,100])for(const lag of [1,2,3]){
 const methods=run({target,lag});
 const m=methods.target;
 if(target===0)assert.deepEqual(m.totals,methods.queue.totals);
 let missing=0;
 for(const site of m.access){
   const need=Math.max(0,Math.ceil((target*site.demand-100*site.onTime)/100));
   assert.equal(site.shortfall,need);
   assert.equal(m.below.includes(site.site),need>0);
   missing+=need;
 }
 assert.equal(m.shortfall,missing);
 for(const [t,r] of m.rounds.entries()){
   const visible=m.rounds.slice(0,Math.max(0,t-lag+1));
   const expected=Array(16).fill(0);
   if(visible.length)for(let j=0;j<8;j++){
     const candidates=visible.at(-1).hospitals.map((last,i)=>{
       const request=visible.reduce((s,p)=>s+p.hospitals[i].demand,last.demand);
       const onTime=visible.reduce((s,p)=>s+p.hospitals[i].onTime,0);
       const spare=12+expected[i]-last.waiting;
       const progress=onTime+Math.max(0,spare);
       return {i,rate:progress/request,eligible:spare<last.demand&&progress*100<target*request};
     }).filter(x=>x.eligible);
     if(!candidates.length)break;
     const tie=x=>(x.i-t-j+32)%16;
     candidates.sort((a,b)=>a.rate-b.rate||tie(a)-tie(b));
     expected[candidates[0].i]++;
   }
   assert.deepEqual(r.hospitals.map(h=>h.reserved),expected);
 }
}
for(const target of [-1,101,null,42.5])assert.throws(()=>run({target}),RangeError);
const boundFor=changes=>resourceStudy(seq,{...settings,sites:1,variation:0,target:100,...changes}).bound;
assert.equal(boundFor({target:0}),null);
assert.equal(boundFor({slots:0,packs:100}).deficit,32);
assert.equal(boundFor({packs:0,slots:100}).deficit,32);
assert.equal(boundFor({packs:8,slots:8}),null);
const fixed=run({target:100,packs:0}).target;
assert.ok(fixed.rounds.every(r=>r.hospitals.every(h=>h.reserved===0)));
const delayed=run({target:100,lag:3}).target;
assert.ok(delayed.rounds.slice(0,5).every(r=>r.hospitals.every(h=>h.reserved===0)));
console.log("Target rounding, lagged decisions, pair limits, tie ordering and queue fallback passed");
if(process.argv.includes("--repeat")){
 for(const lag of [1,2])for(const target of [0,40,60,80,100]){
   const sums=Array(7).fill(0);
   for(let seed=61000;seed<61128;seed++){
     const {totals:t,worstRate,rateGap,below,shortfall}=run({lag,target,demandSeed:seed}).target;
     [t.onTime,t.missed,t.pending,100*worstRate,100*rateGap,below.length,shortfall].forEach((x,i)=>sums[i]+=x/128);
   }
   console.log(lag,target,sums.map(x=>x.toFixed(2)).join(" "));
 }
}
