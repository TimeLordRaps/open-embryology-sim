"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,rankReviews,forecastWorkload}=require("../src/resource_study");
const {reviewPeriod}=require("../src/cohort");
const options={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false};
const settings={signal:"noise",lag:1,first:1,sites:1,start:3,duration:4,extra:8,variation:0,slots:8,packs:8};
const controls={firstSites:1,firstRate:80,otherRate:20,seed:42,local:false};
const seq=periodStudy(options);
const run=(c={},s=seq,threshold=1)=>mixedReviewStudy(s,settings,threshold,{...controls,...c});
const r=run();
assert.deepEqual(r,run());
assert.equal(r.late,2899);
assert.deepEqual(Object.values(r.policies).map(p=>[p.reviews,p.lateReviews,p.resources.totals.missed]),[[460,82,141],[460,200,148],[460,460,147]]);
const ref=forecastWorkload(seq,settings,1).paired;
for(const [rate,key] of [[0,"available"],[100,"late"]]){
 const m=run({firstRate:rate,otherRate:rate});
 assert.deepEqual(m.policies.ratio.resources,ref[key]);
 assert.equal(m.late,rate?m.cases:0);
}
const local=run({local:true});
for(const p of Object.values(local.policies))assert.deepEqual(p.resources,r.policies.ratio.resources);
assert.deepEqual(run({},periodStudy({...options,late:true})).policies,r.policies);
assert.notDeepEqual(run({seed:43}).periods,r.periods);
for(const bad of [{seed:-1},{local:1},{firstSites:17},{otherRate:101},{firstRate:.5}])assert.throws(()=>run(bad),RangeError);
for(const p of Object.values(run({},periodStudy({...options,forecastCorrelation:0}),0).policies)){
 assert.equal(p.selectedError,null);assert.equal(p.reviews,0);
}
function audit(s,m){
 for(const [k,block] of m.periods.entries()){
   const cases=[],delays=new Set(block.lateCases);
   reviewPeriod({...s.options,changedSites:s.rounds[k].changedSites},k+1,1,p=>{
     const id=cases.length+1;
     cases.push({id,site:p.site,...(delays.has(id)?p.late:p.available)});
   });
   const quota=cases.filter(h=>h.review).length;
   for(const [key,ids] of Object.entries(block.selected)){
     const chosen=new Set(ids);
     assert.equal(chosen.size,quota);
     assert.equal(ids.length,quota);
     const policy=m.policies[key];
     const counts=Array(m.sites.length).fill(0);
     for(const id of ids)counts[cases[id-1].site-1]++;
     assert.deepEqual(counts,policy.grid[k]);
     if(m.controls.local)assert.deepEqual(counts,m.policies.ratio.grid[k]);
     for(const [i,x] of counts.entries())assert.equal(policy.resources.rounds[k].hospitals[i].demand,m.baseline.rounds[k].hospitals[i].demand+x);
     for(const x of cases){
       if(key==="ratio")assert.equal(chosen.has(x.id),x.review);
       else if(!chosen.has(x.id))for(const id of ids){
         const y=cases[id-1];
         if(m.controls.local&&x.site!==y.site)continue;
         if(key==="gap")assert(y.gap>=x.gap);
         else assert(y.deviation>x.deviation||y.deviation===x.deviation&&y.ratio>=x.ratio);
       }
     }
   }
 }
}
audit(seq,r);audit(seq,local);
const small=periodStudy({...options,count:131,siteCount:7,changedSites:2,metric:"Femur Length"},2);
audit(small,run({local:true,firstSites:3},small));
const fake=[1,2,3].map(id=>({id,site:1,deviation:1,gap:2,ratio:2,review:id===1,
 get error(){throw Error("Read held-out error");},get observed(){throw Error("Read held-out observation");}}));
assert.deepEqual(rankReviews(fake.reverse(),false),{ratio:[1],gap:[1],uncertainty:[1]});
console.log("Mixed delays, endpoint agreement, per-period quotas, ranking, ties and release isolation passed");

// Hold the pregnancies and surge fixed. Vary only the delay assignment.
if(process.argv.includes("--sensitivity")){
 const rows=[];
 for(let seed=100;seed<132;seed++){
   const {policies:p}=run({seed});
   const stats=x=>({misses:x.resources.totals.missed-p.ratio.resources.totals.missed,
     pending:x.resources.totals.pending-p.ratio.resources.totals.pending,
     selectedError:x.selectedError-p.ratio.selectedError,allLate:x.lateReviews===x.reviews});
   rows.push({seed,gap:stats(p.gap),uncertainty:stats(p.uncertainty)});
 }
 for(const key of ["gap","uncertainty"]){
   const values=rows.map(x=>x[key]);
   const count=fn=>values.filter(fn).length;
   console.log(key,{fewerMisses:count(x=>x.misses<0),tied:count(x=>!x.misses),
     moreMisses:count(x=>x.misses>0),fewerPending:count(x=>x.pending<0),
     morePending:count(x=>x.pending>0),higherSelectedError:count(x=>x.selectedError>0),
     onlyLate:count(x=>x.allLate)});
 }
}
