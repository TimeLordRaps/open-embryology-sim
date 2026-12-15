"use strict";
const assert=require("node:assert/strict");
const {scannerStudy}=require("../src/scanner_cohort");
const {jointCohortData}=require("../src/joint_cohort");
const input={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,
 headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,noiseStream:1,
 scannerModel:{sharedError:.8,scanners:[1,2],commonShare:.5},
 reportWeeks:[[22,26,null],[27,27,30]]};
const study=scannerStudy(input);
const [before,after]=study.example.revisions;
const grid=[0,.25,.5,.75,1];
for(const stat of before.metrics)for(const branch of stat.growth){
 assert.deepEqual(branch.combined.map(row=>row.correlation),grid);
 for(const row of branch.combined){
   for(const key of ["absolute","signed","covered"])assert.equal(row[key],branch[key]);
   assert.equal(row.exampleMean,branch.example.mean);
   assert.equal(row.lost+row.gained,0);
 }
}
let checked=0,crossings=0;
for(const switchWeek of [22,26])for(const persistence of [-.8,0,.8]){
 const transition={after:switchWeek,persistence};
 const {model,reading,update}=jointCohortData({...input,scannerModel:undefined,...study.seeds,
   now:18,actualNoise:3,actualPersistence:.5,transition});
 const totals=grid.map(()=>model.metrics.map(()=>({absolute:0,signed:0,covered:0,lost:0,gained:0})));
 const branches=after.metrics.map(stat=>stat.growth.find(b=>b.after===switchWeek&&b.persistence===persistence));
 for(const [id,path] of model.paths.entries()){
   const x=path[0].map(()=>reading(0)),z=path[1].map(()=>reading(0));
   const base=[];
   for(const [index,rho] of [.4,...grid].entries()){
     const second=path[1].map((v,m)=>m===2?null:v+rho*x[m]+Math.sqrt(1-rho*rho)*z[m]);
     const scans=[input.anchor,{week:22,sizes:[path[0][0]+x[0],path[0][1]+x[1],null]},
       {week:26,sizes:second}];
     const result=update({...input,now:27,scans,partial:true,
       arrivals:[[18,18,18],[22,26,null],[27,27,null]]}).scannerForecast.future[0];
     assert.equal(result.week,30);
     checked++;
     for(const [m,v] of result.updated.entries()){
       const truth=path[2][m],inside=v.low<=truth&&truth<=v.high;
       if(!index){base.push(inside);continue;}
       const t=totals[index-1][m];
       t.absolute+=Math.abs(v.mean-truth);
       t.signed+=v.mean-truth;
       t.covered+=Number(inside);
       t.lost+=Number(base[m]&&!inside);
       t.gained+=Number(!base[m]&&inside);
       if(!id)assert.ok(Math.abs(v.mean-branches[m].combined[index-1].exampleMean)<1e-8);
     }
   }
 }
 for(const [m,b] of branches.entries())for(const [i,row] of b.combined.entries()){
   const t=totals[i][m];
   assert.equal(row.correlation,grid[i]);
   assert.equal(row.covered,b.covered-row.lost+row.gained);
   for(const key of ["covered","lost","gained"])assert.equal(row[key],t[key]);
   for(const key of ["absolute","signed"])assert.ok(Math.abs(row[key]-t[key]/study.count)<1e-8);
   crossings+=row.lost+row.gained;
 }
}
assert.ok(crossings>0);
// Identity controls at longer visit intervals. Matching one setting must
// reproduce the corresponding single-change experiment for every review.
for(const [step,persistence,sharedError] of [[5,0,0],[6,-.8,.75],[4,.8,1]]){
 const start=40-3*step;
 const settings={...input,step,persistence,anchor:{week:start,sizes:[190,160,37]},
   scannerModel:{sharedError,scanners:[1,1],commonShare:0},
   reportWeeks:[[start+step,null,start+2*step],[start+2*step,39,40]]};
 const run=scannerStudy(settings);
 assert.deepEqual(run.example.revisions.map(r=>r.week),[40-step,39]);
 for(const r of run.example.revisions)for(const stat of r.metrics)for(const b of stat.growth){
   const same=b.combined.find(p=>p.correlation===sharedError);
   assert.equal(same.covered,b.covered);
   assert.equal(same.lost+same.gained,0);
   assert.equal(same.absolute,b.absolute);
   assert.equal(same.signed,b.signed);
   assert.equal(same.exampleMean,b.example.mean);
   if(b.persistence===persistence){
     for(const [i,pair] of b.combined.entries()){
       for(const field of ["covered","lost","gained","absolute"])
         assert.equal(pair[field],stat.stress[i][field]);
     }
   }
 }
}
console.log(checked,"direct forecasts matched delayed observations and combined scenarios");
