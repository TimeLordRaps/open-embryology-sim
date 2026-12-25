"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,reviewTradeoffs}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false};
const settings={signal:"noise",lag:1,first:1,sites:1,start:3,duration:4,extra:8,variation:0,slots:8,packs:8};
const controls={firstSites:1,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20}};
function run(o=options,c=controls){
 const source=mixedReviewStudy(periodStudy(o),settings,1,c);
 const g=reviewTradeoffs(source);
 let r,i=0;
 while(!(r=g.next()).done)assert.equal(r.value,++i);
 assert.equal(i,32);
 return r.value;
}
const map=run();
assert.equal(map.cells.length,36);
for(const key of ["cohortSeed","delaySeed"])assert.equal(new Set(map.cohorts.map(x=>x[key])).size,32);
for(const cell of map.cells){
 assert.equal(cell.rows.length,32);
 for(const [start,s] of [[0,cell.initial],[16,cell.repeat]]){
   const rows=cell.rows.slice(start,start+16);
   const sum=fn=>rows.reduce((total,x,i)=>total+fn(x,map.cohorts[start+i]),0);
   assert.equal(s.more,sum((x,b)=>+(x.missed>b.missed)));
   assert.equal(s.fewer,sum((x,b)=>+(x.missed<b.missed)));
   assert.equal(s.lateShare,sum(x=>x.lateReviews)/sum((x,b)=>b.reviews));
   assert.equal(s.missed,sum((x,b)=>x.missed-b.missed)/16);
   if(!cell.weight&&!cell.minimum){
     assert.equal(s.missed,0);assert.equal(s.error,0);assert.equal(s.pending,0);
   }
 }
}
// Direct full policy runs on both sides of the sample boundary.
for(const i of [0,15,16,31]){
 const base=map.cohorts[i];
 const seq=periodStudy({...options,seed:base.cohortSeed});
 for(const idx of [0,8,17,26,35]){
   const {weight,minimum,rows}=map.cells[idx];
   const report=mixedReviewStudy(seq,settings,1,{...controls,seed:base.delaySeed,blend:{weight,minimum}});
   const p=report.policies.protected;
   assert.equal(base.reviews,p.reviews);
   assert.equal(base.missed,report.policies.ratio.resources.totals.missed);
   assert.equal(rows[i].lateReviews,p.lateReviews);
   assert.equal(rows[i].selectedError,p.selectedError);
   for(const key of ["missed","pending","onTime"])assert.equal(rows[i][key],p.resources.totals[key]);
   assert.equal(rows[i].unavailable,report.periods.flatMap(r=>r.limits).reduce((s,x)=>s+x.unavailable,0));
 }
}
const small={...options,count:131,siteCount:3,changedSites:2,trainingCount:128};
const other=run(small,{...controls,local:true,blend:{weight:17,minimum:13},firstRate:100,otherRate:100});
assert.equal(other.cells.length,49);
assert(other.cells.every(c=>c.initial.missed===0&&c.repeat.pending===0));
assert(other.cells.some(c=>c.initial.unavailable>0));
const empty=run({...small,forecastCorrelation:0});
assert(empty.cells.every(c=>c.initial.error===null&&c.repeat.lateShare===null));
console.log("32 cohorts, direct replays, local quotas, custom axes, scarce groups and empty selections passed");
