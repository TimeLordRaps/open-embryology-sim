"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,rankReviews,repeatMixedReviews}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false};
const settings={signal:"noise",lag:1,first:1,sites:1,start:3,duration:4,extra:8,variation:0,slots:8,packs:8};
const controls={firstSites:1,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20}};
const seq=periodStudy(options);
const run=(changes={},s=seq)=>mixedReviewStudy(s,settings,1,{...controls,...changes});
const original=run();
assert.equal(original.policies.protected.lateReviews,366);
assert.equal(original.policies.protected.resources.totals.missed,145);
for(const blend of [{weight:101,minimum:1},{weight:1,minimum:51},{minimum:0},{weight:2.1,minimum:0}])
 assert.throws(()=>run({blend}),RangeError);
for(const weight of [0,100]){
 const m=run({blend:{weight,minimum:0}});
 assert.deepEqual(m.policies.combined,weight?m.policies.uncertainty:m.policies.ratio);
 assert.deepEqual(m.policies.combined,m.policies.protected);
}
const local=run({local:true});
assert.deepEqual(local.policies.protected.resources,local.policies.ratio.resources);
const allLate=run({firstRate:100,otherRate:100});
assert(allLate.periods.every(x=>x.limits[0].unavailable===x.limits[0].minimum));
assert.deepEqual(allLate.policies.combined,allLate.policies.protected);
// Exhaust all subsets in small pools. Verify protected selections maximize
// the combined score subject to each feasible reporting-group minimum.
for(let n=1;n<=8;n++)for(let count=0;count<=n;count++)for(let late=0;late<=n;late++){
 const f=Array.from({length:n},(_,i)=>({id:i+1,site:1,review:i<count,ratio:n-i,late:i<late,deviation:i<late?2:1,
   gap:i,get error(){throw Error("Outcome leakage");}}));
 const limits=[],r=rankReviews(f,false,controls.blend,limits);
 const minimum=Math.min(Math.floor(count/2),Math.ceil(.2*count));
 const score=x=>f.reduce((s,y)=>s+Math.sign(x.ratio-y.ratio)+Math.sign(x.deviation-y.deviation),0);
 const sum=xs=>xs.reduce((s,x)=>s+score(x),0);
 const valid=xs=>xs.length===count&&xs.filter(x=>x.late).length>=Math.min(late,minimum)&&
   xs.filter(x=>!x.late).length>=Math.min(n-late,minimum);
 const chosen=f.filter(x=>r.protected.includes(x.id));
 assert(valid(chosen));
 for(let mask=0;mask<2**n;mask++){
   const xs=f.filter((_,i)=>mask&(1<<i));
   if(valid(xs))assert(sum(chosen)>=sum(xs));
 }
}
const g=repeatMixedReviews(original);
let it,progress=0;
while(!(it=g.next()).done)assert.equal(it.value,++progress);
assert.equal(progress,16);
const rows=it.value.rows;
const blocks=new Set(),delayBlocks=new Set();
for(const {cohortSeed,delaySeed} of [{cohortSeed:options.seed,delaySeed:controls.seed},...rows]){
 for(let b=0;b<7;b++){
   const start=(cohortSeed+Math.imul(0x6d2b79f5,b*8192*16))>>>0;
   assert(!blocks.has(start));blocks.add(start);
   assert.equal(start%(8192*16),options.seed);
 }
 const start=(delaySeed^0xc7f031a9)>>>0;
 assert(!delayBlocks.has(start));delayBlocks.add(start);
 assert.equal(start%(8192*16),((controls.seed^0xc7f031a9)>>>0)%(8192*16));
}
for(const x of rows){
 for(const p of Object.values(x.policies))assert.equal(p.reviews,x.policies.ratio.reviews);
}
const last=rows.at(-1);
const replay=run({seed:last.delaySeed},periodStudy({...options,seed:last.cohortSeed}));
assert.equal(replay.policies.protected.selectedError,last.policies.protected.selectedError);
assert.equal(replay.policies.protected.resources.totals.missed,last.policies.protected.missed);
for(const key of ["combined","protected"]){
 const count=fn=>rows.filter(x=>fn(x.policies[key],x.policies.ratio)).length;
 console.log(key,{more:count((a,b)=>a.missed>b.missed),fewer:count((a,b)=>a.missed<b.missed),
   onlyLate:count(a=>a.lateReviews===a.reviews),larger:count((a,b)=>a.selectedError>b.selectedError)});
}
console.log("Quota feasibility, exhaustive small-pool ranking, nonoverlapping sample blocks and replay passed");
