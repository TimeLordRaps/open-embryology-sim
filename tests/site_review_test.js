"use strict";
const assert=require("node:assert/strict");
const {forecastCohort,poolSites,reviewSites}=require("../src/cohort");
const opts={metric:"Head Circumference",count:2048,seed:103,assumed:5,actual:8,persistence:0.7,late:false,changedSites:1};
const n=forecastCohort(opts).network;
assert.equal(n.review.noise.status,"Local only");
assert.equal(n.review.noise.flags.length,1);
const [flag]=n.review.noise.flags;
assert.equal(flag.site,1);
assert.equal(flag.peerStatus,"No flag");
assert.equal(flag.peerCount,1920);
assert.equal(flag.peerDistance,poolSites(n.packets.slice(1)).noise.distance);
assert.deepEqual(reviewSites(structuredClone(n.packets)).review,n.review);
// Artificial sufficient statistics for exact cancellations and missing data.
function packet(site,shift){
 const absent={count:0,mean:0,scatter:0};
 const stats=mean=>({count:100,mean,scatter:99});
 return {site,metric:opts.metric,history:{noise:stats(0),growth:absent},
   current:{noise:shift===null?absent:stats(shift),growth:absent}};
}
const opposite=reviewSites([packet(9,1),packet(3,-1)]);
assert.equal(opposite.pooled.noise.status,"No flag");
assert.equal(opposite.review.noise.status,"Local only");
assert.ok(opposite.review.noise.opposing);
assert.deepEqual(opposite.review.noise.flags.map(f=>f.site),[9,3]);
assert.equal(opposite.review.growth.status,"Incomplete");
assert.deepEqual(opposite.review.growth.unknown,[9,3]);
const partial=reviewSites([packet(1,0),packet(2,null)]);
assert.equal(partial.review.noise.status,"Incomplete");
const sparse=reviewSites([packet(1,1),packet(2,null)]);
assert.equal(sparse.review.noise.flags[0].peerDistance,null);
assert.equal(sparse.review.noise.flags[0].peerStatus,"Unknown");
assert.equal(reviewSites([packet(1,.35),packet(2,.35)]).review.noise.status,"Pooled flag");
assert.throws(()=>reviewSites([packet(1,1),packet(1,2)]),RangeError);
assert.throws(()=>reviewSites([packet(1,1)]),RangeError);
console.log("Local masking, peer exclusion, cancellation, incomplete evidence and pooled-only flags passed");
if(process.argv.includes("--repeat")){
 for(const changedSites of [0,1,16]){
   const stats={};
   for(let seed=100;seed<164;seed++){
     const {review,pooled}=forecastCohort({...opts,seed,changedSites}).network;
     for(const [key,r] of Object.entries(review)){
       const t=stats[key]??={pooled:0,either:0,changedLocal:0,otherLocal:0,changedWithoutPool:0};
       const pool=pooled[key].status==="Flagged",hit=r.flags.some(f=>f.site<=changedSites);
       t.pooled+=Number(pool);t.either+=Number(pool||r.flags.length>0);
       t.changedLocal+=Number(hit);t.otherLocal+=Number(r.flags.some(f=>f.site>changedSites));
       t.changedWithoutPool+=Number(hit&&!pool);
     }
   }
   console.log(changedSites,stats);
 }
}
