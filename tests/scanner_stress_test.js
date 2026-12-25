"use strict";
const assert=require("node:assert/strict");
const {scannerStudy}=require("../src/scanner_cohort");
const {jointCohortData}=require("../src/joint_cohort");
const base={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,
 headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,noiseStream:1,
 scannerModel:{sharedError:.8,scanners:[1,2],commonShare:.5},
 reportWeeks:[[22,26,null],[27,27,30]]};
const study=scannerStudy(base),revisions=study.example.revisions;
assert.deepEqual(revisions.map(r=>r.week),[26,27]);
const grid=[0,.25,.5,.75,1];
for(const stat of revisions[0].metrics){
 assert.deepEqual(stat.stress.map(v=>v.correlation),grid);
 for(const row of stat.stress){
   assert.equal(row.covered,stat.covered);
   assert.equal(row.absolute,stat.absolute);
   assert.equal(row.lost+row.gained,0);
 }
}
// Directly reconstruct every forecast at week 27 with the model held at
// 0.4. Never supply either withheld value, even for the perfect correlation.
const {model,reading,update}=jointCohortData({...base,scannerModel:undefined,...study.seeds,now:18,actualNoise:3,actualPersistence:.5});
const tally=grid.map(()=>[0,1,2].map(()=>({covered:0,lost:0,gained:0,sum:0})));
for(const path of model.paths){
 const x=path[0].map(()=>reading(0)),z=path[1].map(()=>reading(0));
 const outputs=[.4,...grid].map(rho=>{
   const sizes=path[1].map((v,m)=>m===2?null:v+x[m]*rho+z[m]*Math.sqrt((1-rho)*(1+rho)));
   const scans=[base.anchor,{week:22,sizes:[path[0][0]+x[0],path[0][1]+x[1],null]},{week:26,sizes}];
   const result=update({...base,now:27,scans,partial:true,arrivals:[[18,18,18],[22,26,null],[27,27,null]]}).scannerForecast.future[0];
   assert.equal(result.week,30);
   return result.updated.map(({mean,low,high},m)=>({
     inside:path[2][m]>=low&&path[2][m]<=high,error:Math.abs(path[2][m]-mean)
   }));
 });
 for(const [i,rows] of tally.entries())for(const [m,t] of rows.entries()){
   const {inside,error}=outputs[i+1][m];
   t.sum+=error;
   t.covered+=Number(inside);
   t.lost+=Number(outputs[0][m].inside&&!inside);
   t.gained+=Number(!outputs[0][m].inside&&inside);
 }
}
for(const [m,stat] of revisions[1].metrics.entries()){
 for(const [i,row] of stat.stress.entries()){
   const t=tally[i][m];
   assert.equal(row.correlation,grid[i]);
   assert.equal(row.covered,stat.covered-row.lost+row.gained);
   for(const field of ["covered","lost","gained"])assert.equal(row[field],t[field]);
   assert.ok(Math.abs(row.absolute-t.sum/study.count)<1e-8);
 }
}
for(const sharedError of grid){
 const run=scannerStudy({...base,scannerModel:{...base.scannerModel,sharedError,scanners:[1,1]}});
 for(const stat of run.example.revisions[1].metrics){
   const matched=stat.stress.find(row=>row.correlation===sharedError);
   assert.equal(matched.covered,stat.covered);
   assert.equal(matched.absolute,stat.absolute);
   assert.equal(matched.gained+matched.lost,0);
 }
}
console.log(study.count*6,"direct scanner stress replays passed");
