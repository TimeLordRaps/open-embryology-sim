"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {reviewForecast}=require("../src/cohort");
const {forecastWorkload,resourceStudy}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false};
const settings={signal:"noise",lag:1,first:1,sites:3,start:3,duration:4,extra:8,variation:6,slots:12,packs:8};
const seq=periodStudy(options),r=forecastWorkload(seq,settings,1);
assert.equal(r.reviews,486);
assert.deepEqual(r.baseline,resourceStudy(seq,settings).methods.target);
assert.deepEqual(r,forecastWorkload(seq,settings,1));
assert.deepEqual([r.baseline.totals.missed,r.expanded.totals.missed],[27,224]);
for(const [k,sites] of r.periods.entries()){
 assert.equal(sites.reduce((s,h)=>s+h.cases,0),options.count);
 for(const [i,h] of sites.entries()){
   assert.equal(r.expanded.rounds[k].hospitals[i].demand-r.baseline.rounds[k].hospitals[i].demand,h.count);
   assert.deepEqual(h.example.inputs,[18,24,28]);
   assert.equal(h.example.ratio,Math.abs(h.example.independent-h.example.persistent)/h.example.deviation);
 }
}
const zero=forecastWorkload(periodStudy({...options,forecastCorrelation:0}),settings,0);
assert.equal(zero.reviews,0);
assert.deepEqual(zero.baseline,zero.expanded);
const late=forecastWorkload(periodStudy({...options,late:true}),settings,1);
assert(late.periods.flat().every(h=>h.example.inputs.join()==="18,24"));
const earlier=[18,24,28].map((week,i)=>({week,status:"Available",release:i===2?32*168:week*168+1,observed:150+i*30}));
const first=reviewForecast(options.metric,earlier,5,.7,0);
earlier[2].observed=999;
assert.deepEqual(first,reviewForecast(options.metric,earlier,5,.7,0));
assert.equal(reviewForecast(options.metric,earlier,5,.7,first.ratio).review,false);
for(const x of [NaN,-1,11])assert.throws(()=>forecastWorkload(seq,settings,x),RangeError);
console.log("Forecast workload, release boundary, exact threshold, paired replay and zero disagreement passed",late.reviews);

assert.equal(zero.heldOut.review,null);
const regroup=forecastWorkload(seq,settings,.5);
const totalError=x=>x.heldOut.review*x.reviews+x.heldOut.other*(6*options.count-x.reviews);
assert(Math.abs(totalError(r)-totalError(regroup))<1e-7);
console.log(r.heldOut,late.heldOut);

const {inspectDelayPair,delayComparison}=require("../src/resource_study");
assert.deepEqual(r.paired,late.paired);
assert.deepEqual(r.paired.late,late.expanded);
assert.deepEqual(r.paired.available,r.expanded);
assert.equal(zero.paired.groups.lost.availableError,null);
assert.equal(zero.paired.groups.neither.count,12288);
assert.equal(zero.paired.widerSmallerGap.count,0);
assert.deepEqual(["both","lost","gained","neither"].map(k=>r.paired.groups[k].count),[105,381,251,11551]);
assert.equal(r.paired.groups.lost.worse,228);
assert.equal(r.paired.widerSmallerGap.count,4970);
assert.equal(r.paired.widerSmallerRatio.count,6463);
assert.throws(()=>inspectDelayPair(r,1,1,129),RangeError);
assert.throws(()=>inspectDelayPair(r,7,2,1),RangeError);
for(const o of [options,{...options,metric:"Femur Length",late:true,count:131,siteCount:7,changedSites:3,forecastCorrelation:-.4}]){
 const sequence=periodStudy(o,2);
 const report=forecastWorkload(sequence,settings,.75);
 const ids=new Set(),groups={both:0,lost:0,gained:0,neither:0};
 let sum=0;
 const cases=Array.from({length:6},()=>Array.from({length:o.siteCount??16},()=>[0,0]));
 delayComparison(sequence,settings,.75,p=>{
   const {available:a,late:b,period,site,caseAtSite}=p;
   ids.add([period,site,caseAtSite].join("/"));
   assert.deepEqual(a.inputs,[18,24,28]);
   assert.deepEqual(b.inputs,[18,24]);
   assert.equal(a.error,Math.abs(p.observed-a.persistent));
   assert.equal(b.error,Math.abs(p.observed-b.persistent));
   sum+=b.error-a.error;
   const key=a.review?(b.review?"both":"lost"):(b.review?"gained":"neither");
   groups[key]++;
   const cell=cases[period-1][site-1];
   cell[0]+=Number(a.ratio>.75);cell[1]+=Number(b.ratio>.75);
 });
 assert.equal(ids.size,o.count*6);
 const {all}=report.paired;
 assert(Math.abs(sum/ids.size-(all.lateError-all.availableError))<1e-9);
 for(const [key,g] of Object.entries(report.paired.groups)){
   assert.equal(groups[key],g.count);
   assert.equal(g.better+g.worse+g.tied,g.count);
   if(g.example){
     const p=g.example;
     assert.deepEqual(inspectDelayPair(report,p.period,p.site,p.caseAtSite),p);
   }
 }
 for(const [k,sites] of cases.entries())for(const [i,cell] of sites.entries()){
   const demand=report.baseline.rounds[k].hospitals[i].demand;
   assert.equal(report.paired.available.rounds[k].hospitals[i].demand,demand+cell[0]);
   assert.equal(report.paired.late.rounds[k].hospitals[i].demand,demand+cell[1]);
 }
}
console.log("Matched release scenarios, transitions, empty groups, uneven sites and replay passed");
