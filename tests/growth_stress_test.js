"use strict";
const assert=require("node:assert/strict");
const {scannerStudy}=require("../src/scanner_cohort");
const {jointCohortData}=require("../src/joint_cohort");
const input={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,
 headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,noiseStream:1,
 scannerModel:{sharedError:.8,scanners:[1,2],commonShare:.5},
 reportWeeks:[[22,26,null],[27,27,30]]};
const study=scannerStudy(input);
const revisions=study.example.revisions;
assert.deepEqual(revisions.map(r=>r.week),[26,27]);
const cases=[22,26].flatMap(after=>[-.8,0,.8].map(persistence=>({after,persistence})));
let checked=0;
for(const [branch,transition] of cases.entries()){
 const {model,reading,update}=jointCohortData({...input,scannerModel:undefined,...study.seeds,
   now:18,actualNoise:3,actualPersistence:.5,transition});
 const sums=revisions.map(()=>model.metrics.map(()=>({covered:0,absolute:0,signed:0})));
 for(const [id,path] of model.paths.entries()){
   const x=path[0].map(()=>reading(0)),z=path[1].map(()=>reading(0));
   const sizes=[path[0].map((v,m)=>v+x[m]),path[1].map((v,m)=>v+.4*x[m]+Math.sqrt(.84)*z[m])];
   for(const [j,r] of revisions.entries()){
     const scans=[input.anchor,...sizes.map((row,k)=>({week:study.weeks[k],
       sizes:row.map((v,m)=>r.visible[k][m]===null?null:v)}))];
     const result=update({...input,now:r.week,scans,partial:true,
       arrivals:[[18,18,18],...input.reportWeeks]}).scannerForecast.future[0];
     assert.equal(result.week,30);
     for(const [m,v] of result.updated.entries()){
       const row=r.metrics[m].growth[branch],t=sums[j][m],truth=path[2][m];
       t.signed+=v.mean-truth;
       t.absolute+=Math.abs(v.mean-truth);
       t.covered+=Number(truth>=v.low&&truth<=v.high);
       if(!id){
         for(let visit=0;visit<3;visit++)assert.ok(Math.abs(row.example.sizes[visit]-path[visit][m])<1e-8);
         assert.equal(row.after,transition.after);
         assert.equal(row.persistence,transition.persistence);
         assert.ok(Math.abs(row.example.mean-v.mean)<1e-8);
         assert.ok(Math.abs(row.example.outcome-truth)<1e-8);
         if(transition.after===26||r.week===26)assert.equal(row.example.mean,r.forecast[m].mean);
       }
     }
     checked++;
   }
 }
 for(const [j,r] of revisions.entries())for(const [m,stat] of r.metrics.entries()){
   const row=stat.growth[branch],t=sums[j][m];
   assert.equal(row.covered,t.covered);
   for(const key of ["absolute","signed"])assert.ok(Math.abs(row[key]-t[key]/study.count)<1e-8);
 }
}
for(const persistence of [-.8,0,.8]){
 const run=scannerStudy({...input,persistence});
 for(const r of run.example.revisions)for(const stat of r.metrics){
   for(const row of stat.growth.filter(x=>x.persistence===persistence)){
     assert.equal(row.covered,stat.covered);
     assert.equal(row.absolute,stat.absolute);
   }
 }
}
// At perfect persistence no fresh innovation appears in the original
// sizes after the first interval. A later switch still needs those draws.
for(const [step,persistence] of [[5,-1],[6,1]]){
 const anchor={week:40-3*step,sizes:[205,175,40]};
 const config={...input,step,persistence,anchor,spread:0,reportWeeks:[[null,null,null],[40,40,40]]};
 const run=scannerStudy(config);
 const [review]=run.example.revisions;
 assert.equal(run.example.revisions.length,1);
 assert.equal(run.weeks[2],40);
 for(const after of run.weeks.slice(0,2)){
   const {model}=jointCohortData({...config,scannerModel:undefined,...run.seeds,now:anchor.week,
     actualNoise:3,actualPersistence:persistence,transition:{after,persistence:0}});
   for(const [m,stat] of review.metrics.entries()){
     const row=stat.growth.find(v=>v.after===after&&v.persistence===0);
     const {low,high,mean}=review.forecast[m];
     assert.equal(row.example.mean,mean);
     assert.equal(row.example.outcome,model.paths[0][2][m]);
     assert.equal(row.covered,model.paths.filter(path=>path[2][m]>=low&&path[2][m]<=high).length);
     assert.equal(row.absolute,model.paths.reduce((n,path)=>n+Math.abs(path[2][m]-mean),0)/run.count);
   }
 }
}
console.log(checked,"direct growth transition forecasts matched both review cutoffs");
