"use strict";
const assert=require("node:assert/strict");
const {scannerStudy}=require("../src/scanner_cohort");
const {jointCohortData}=require("../src/joint_cohort");
const input={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,
 headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,noiseStream:1,
 scannerModel:{sharedError:.8,scanners:[1,2],commonShare:.5},
 reportWeeks:[[22,26,null],[27,27,30]]};
const study=scannerStudy(input);
const [before,review]=study.example.revisions;
const hidden=scannerStudy({...input,reportWeeks:[[22,26,null],[null,null,null]]});
assert.deepEqual(before,hidden.example.revisions[0]);
const empty=scannerStudy({...input,reportWeeks:[[null,null,null],[null,30,null]]});
for(const {sensitivity:s} of empty.example.revisions[0].metrics){
 assert.equal(s.span,0);
 assert.equal(s.visible,0);
 for(const world of [s.matched,s.changed]){
   assert.equal(world.beyond.count,0);
   assert.equal(world.beyond.absolute,null);
   assert.equal(world.within.count,2000);
 }
}
// Change every held-out target and every unavailable reading in memory.
// The scores must respond, while the pre-outcome groups stay identical.
const source=require("../src/joint_cohort");
try{
 source.jointCohortData=settings=>{
   const run=jointCohortData(settings);
   for(const path of run.model.paths){
     path[0][2]+=50;
     path[1][2]-=50;
     path[2]=path[2].map(x=>x+100);
   }
   return run;
 };
 const poisoned=scannerStudy(input);
 for(const [j,r] of poisoned.example.revisions.entries()){
   const initial=study.example.revisions[j];
   assert.deepEqual(r.forecast,initial.forecast);
   for(const [m,stat] of r.metrics.entries()){
     const original=initial.metrics[m].sensitivity,altered=stat.sensitivity;
     for(const key of ["span","group","means","visible"])assert.deepEqual(altered[key],original[key]);
     for(const scenario of ["matched","changed"])for(const group of ["within","beyond"])
       assert.equal(altered[scenario][group].count,original[scenario][group].count);
     assert.ok(stat.absolute>initial.metrics[m].absolute+50);
   }
 }
}finally{
 source.jointCohortData=jointCohortData;
}
for(const r of study.example.revisions)for(const stat of r.metrics){
 assert.deepEqual(stat.sensitivity.changed,stat.growth[0].combined[0].groups);
 for(const branch of stat.growth)for(const pair of branch.combined){
   const {within,beyond}=pair.groups;
   assert.equal(within.count+beyond.count,study.count);
   assert.equal(within.covered+beyond.covered,pair.covered);
   if(r===before)assert.equal(within.count,stat.sensitivity.matched.within.count);
 }
}
let checks=0;
for(const [branch,c] of [[null,null],[0,0],[1,2],[2,4],[3,1],[4,3],[5,0]]){
 const chosen=branch===null?null:review.metrics[0].growth[branch];
 const transition=chosen?{after:chosen.after,persistence:chosen.persistence}:null;
 const rho=chosen?[0,.25,.5,.75,1][c]:.4;
 const {model,reading,update}=jointCohortData({...input,scannerModel:undefined,...study.seeds,
   now:18,actualNoise:3,actualPersistence:.5,transition});
 const bucket=()=>({count:0,covered:0,total:0});
 const sums=model.metrics.map(()=>({within:bucket(),beyond:bucket()}));
 for(const [id,path] of model.paths.entries()){
   const x=path[0].map(()=>reading(0)),z=path[1].map(()=>reading(0));
   const errors=x.map((v,m)=>rho*v+Math.sqrt(1-rho*rho)*z[m]);
   const scans=[input.anchor,{week:22,sizes:[path[0][0]+x[0],path[0][1]+x[1],null]},
     {week:26,sizes:[path[1][0]+errors[0],path[1][1]+errors[1],null]}];
   const predictions=[.5,-.8,0,.8].map(persistence=>update({...input,persistence,now:27,
     scans,partial:true,arrivals:[[18,18,18],[22,26,null],[27,27,null]]}));
   checks+=predictions.length;
   for(const [m,stat] of review.metrics.entries()){
     const {mean,low,high}=predictions[0].scannerForecast.future[0].updated[m];
     const means=predictions.slice(1).flatMap(r=>[r.future[0].updated[m].mean,r.scannerForecast.future[0].updated[m].mean]);
     const span=Math.max(mean,...means)-Math.min(mean,...means);
     const group=span>(high-low)/2?"beyond":"within";
     if(!chosen&&!id){
       const s=stat.sensitivity;
       assert.equal(s.visible,4);
       assert.equal(s.group,group);
       assert.ok(Math.abs(s.span-span)<1e-8);
       for(const [j,value] of means.entries())assert.ok(Math.abs(s.means[j]-value)<1e-8);
     }
     const t=sums[m][group],outcome=path[2][m];
     t.count++;
     t.total+=Math.abs(mean-outcome);
     t.covered+=Number(low<=outcome&&outcome<=high);
   }
 }
 for(const [m,stat] of review.metrics.entries()){
   const scores=chosen?stat.growth[branch].combined[c].groups:stat.sensitivity.matched;
   for(const key of ["within","beyond"]){
     const t=sums[m][key],row=scores[key];
     assert.equal(row.count,t.count);
     assert.equal(row.covered,t.covered);
     if(t.count)assert.ok(Math.abs(row.absolute-t.total/t.count)<1e-8);
     else assert.equal(row.absolute,null);
   }
 }
}
console.log(checks,"direct forecasts matched sensitivity and separate outcome scoring");
