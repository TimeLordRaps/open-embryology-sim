"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,calibrateArrivals}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:265,assumed:5,actual:8,persistence:.7,late:false,siteCount:5,changedSites:3,trainingCount:128};
const settings={signal:"noise",lag:1,first:1,sites:2,start:3,duration:4,extra:8,variation:5,slots:19,packs:14,demandSeed:4294967260};
const controls={firstSites:2,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20},
 costs:{timelySlots:1,timelyPacks:3,delayedSlots:4,delayedPacks:1,first:false},projected:true,percentile:80};
const report=mixedReviewStudy(periodStudy(options),settings,.75,controls);
function run(stress){
 const g=calibrateArrivals(report,stress);
 let r;do{r=g.next()}while(!r.done);
 return r.value;
}
for(const bad of [{first:6,extra:10},{first:1,extra:4},{first:2,extra:1.2},{first:0,extra:7}])
 assert.throws(()=>run(bad),RangeError);
const same=run({first:1,extra:8}),shift=run({first:5,extra:31});
assert.deepEqual(same.comparisons.original,same.comparisons.shifted);
for(const field of ["corrections","bySite","fitSeeds","summary"])assert.deepEqual(same[field],shift[field]);
assert.deepEqual(same.comparisons.original,shift.comparisons.original);
const replay=(seed,stress={},adjust=false)=>mixedReviewStudy(periodStudy({...options,seed:seed.cohortSeed}),
 {...settings,...stress,demandSeed:seed.demandSeed},.75,{...controls,seed:seed.delaySeed},null,
 adjust?shift.corrections:null,adjust?shift.bySite:null).policies;
const fit=shift.fitSeeds.map(x=>replay(x));
const fields={slots:"arrivalSlots",packs:"arrivalPacks"};
for(const [key,sites] of Object.entries(shift.bySite))for(const [i,c] of sites.entries()){
 for(const [name,field] of Object.entries(fields)){
   const h=fit.flatMap(p=>p[key].resources.rounds.map(r=>r.hospitals[i])).filter(x=>x.forecast);
   const differences=h.map(x=>x[field]-x.forecast[name].plan).sort((a,b)=>a-b);
   const outside=h.map(x=>Math.max(x.forecast[name].low-x[field],x[field]-x.forecast[name].high,0)).sort((a,b)=>a-b);
   assert.deepEqual(c[name],{count:64,pad:outside[51],shift:differences[51]});
 }
}
for(const [scenario,group] of Object.entries(shift.comparisons)){
 const histories=shift.tests.map(x=>replay(x,scenario==="shifted"?shift.stress:{},true));
 for(const [key,methods] of Object.entries(group)){
   for(const [method,field] of Object.entries({raw:"resources",pooled:"adjusted",local:"siteAdjusted"})){
     const sites=methods[method];
     for(const metric of ["missed","pending","onTime"]){
       assert.equal(sites[0][metric],sites.slice(1).reduce((s,h)=>s+h[metric],0));
       assert.equal(sites[0][metric],shift.tests.reduce((s,t)=>s+t[scenario][key][method][metric],0));
     }
     for(const [j,h] of sites.slice(1).entries()){
       const rows=histories.flatMap(p=>p[key][field].rounds.map(r=>r.hospitals[j]));
       assert.equal(h.missed,rows.reduce((s,r)=>s+r.missed,0));
       for(const [name,arrival] of Object.entries(fields)){
         const a=h[name],eligible=rows.filter(x=>x.forecast);
         assert.equal(a.count,eligible.length);
         assert.equal(a.inside,eligible.filter(x=>x[arrival]>=x.forecast[name].low&&x[arrival]<=x.forecast[name].high).length);
         assert.equal(a.intervalScore,eligible.reduce((s,x)=>{
           const f=x.forecast[name],y=x[arrival];
           return s+f.high-f.low+10*Math.max(0,y-f.high,f.low-y);
         },0)/eligible.length);
       }
     }
   }
   if(scenario==="original")assert.equal(methods.pooled[0].slots.inside,shift.summary[key].slots.adjusted.inside);
 }
}
for(const seed of shift.tests.slice(0,2)){
 const a=replay(seed,{},true),b=replay(seed,shift.stress,true);
 for(const key of Object.keys(a)){
   for(const [t,r] of b[key].siteAdjusted.rounds.entries())for(const [i,h] of r.hospitals.entries()){
     const original=a[key].siteAdjusted.rounds[t].hospitals[i];
     if(t<settings.start)assert.deepEqual(h.forecast,original.forecast);
     for(const [name,field] of Object.entries(fields)){
       const raw=b[key].resources.rounds[t].hospitals[i];
       if(!h.forecast)continue;
       const f=raw.forecast[name],g=h.forecast[name],c=shift.bySite[key][i][name];
       assert.equal(g.low,Math.max(12,f.low-c.pad));assert.equal(g.high,f.high+c.pad);
       assert.equal(g.plan,Math.min(g.high,Math.max(g.low,f.plan+c.shift)));
       assert.equal(h[field],raw[field]);
     }
   }
 }
}
console.log("Local corrections, frozen surge replay, site accounting, delayed visibility and identical-scenario parity passed");
