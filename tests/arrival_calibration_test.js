"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,calibrateArrivals}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:265,assumed:5,actual:8,persistence:.7,late:false,siteCount:5,changedSites:3,trainingCount:128};
const settings={signal:"noise",lag:1,first:1,sites:2,start:3,duration:4,extra:8,variation:5,slots:19,packs:14,demandSeed:4294967260};
const controls={firstSites:2,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20},
 costs:{timelySlots:1,timelyPacks:3,delayedSlots:4,delayedPacks:1,first:false},projected:true,percentile:80};
function finish(g){
 let r,i=0;
 while(!(r=g.next()).done){
   assert.deepEqual(r.value,{phase:i<16?"Fitting":"Testing",completed:i%16+1});
   i++;
 }
 assert.equal(i,32);
 return r.value;
}
const base=mixedReviewStudy(periodStudy(options),settings,.75,controls);
assert.throws(()=>finish(calibrateArrivals({...base,settings:{...settings,lag:3}})),RangeError);
assert.throws(()=>finish(calibrateArrivals({...base,controls:{...controls,percentile:null}})),RangeError);
function audit(source){
 const result=finish(calibrateArrivals(source));
 const {controls,settings,threshold,fitSeeds,tests,corrections}=result;
 const all=fitSeeds.concat(tests);
 for(const key of ["cohortSeed","delaySeed","demandSeed"])assert.equal(new Set(all.map(s=>s[key])).size,32);
 function run(s,adjust=null){
   return mixedReviewStudy(periodStudy({...options,seed:s.cohortSeed}),{...settings,demandSeed:s.demandSeed},threshold,
     {...controls,seed:s.delaySeed},null,adjust).policies;
 }
 const fit=fitSeeds.map(s=>run(s));
 for(const key of Object.keys(corrections))for(const [k,field] of [["slots","arrivalSlots"],["packs","arrivalPacks"]]){
   const rows=fit.flatMap(m=>m[key].resources.rounds.flatMap(r=>r.hospitals.filter(h=>h.forecast)));
   const c=corrections[key][k];
   assert.equal(c.count,16*options.siteCount*(6-2*settings.lag));
   function quantile(xs,p,q){
     assert(xs.filter(v=>v<=q).length*100>=xs.length*p);
     assert(xs.filter(v=>v<q).length*100<xs.length*p);
   }
   quantile(rows.map(h=>Math.max(h.forecast[k].low-h[field],h[field]-h.forecast[k].high,0)),80,c.pad);
   quantile(rows.map(h=>h[field]-h.forecast[k].plan),controls.percentile,c.shift);
 }
 for(const t of tests){
   const policies=run(t,corrections);
   for(const [key,p] of Object.entries(policies)){
     const out=t.outcomes[key];
     assert.deepEqual(out.before,p.resources.totals);
     assert.deepEqual(out.after,p.adjusted.totals);
     assert.equal(out.before.demand,out.after.demand);
     for(const [k,field] of [["slots","arrivalSlots"],["packs","arrivalPacks"]]){
       const c=corrections[key][k];
       let score=0,count=0,inside=0;
       for(const [i,r] of p.adjusted.rounds.entries())for(const [j,h] of r.hospitals.entries()){
         const raw=p.resources.rounds[i].hospitals[j];
         assert.equal(h[field],raw[field]);
         if(!raw.forecast){assert.deepEqual(h,raw);continue;}
         const before=raw.forecast[k],f=h.forecast[k],y=h[field];
         assert.equal(f.low,Math.max(12,before.low-c.pad));
         assert.equal(f.high,before.high+c.pad);
         assert.equal(f.plan,Math.min(f.high,Math.max(f.low,before.plan+c.shift)));
         score+=f.high-f.low+10*(y<f.low?f.low-y:y>f.high?y-f.high:0);
         inside+=Number(y>=f.low&&y<=f.high);
         count++;
       }
       assert.equal(out.adjusted[k].intervalScore,score/count);
       assert.equal(out.adjusted[k].inside,inside);
       assert(inside>=out.raw[k].inside);
     }
   }
 }
 for(const [key,s] of Object.entries(result.summary)){
   const pairs=tests.map(t=>t.outcomes[key]);
   assert.equal(s.missed.change,pairs.reduce((sum,x)=>sum+x.after.missed-x.before.missed,0));
   assert.equal(s.slots.adjusted.inside,pairs.reduce((sum,x)=>sum+x.adjusted.slots.inside,0));
 }
}
audit(base);
audit({...base,settings:{...settings,lag:2},controls:{...controls,percentile:10}});
console.log("Disjoint fits, frozen corrections, held-out replay, interval scoring and fallback behavior passed");
