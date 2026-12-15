"use strict";
const assert=require("node:assert/strict");
const {scannerStudy}=require("../src/scanner_cohort");
const input={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,
 headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,noiseStream:1,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5}};
function snapshot(settings,mask){
 const reportWeeks=[22,26].map((w,j)=>[0,1,2].map(m=>mask&(1<<(j*3+m))?w:null));
 return scannerStudy({...settings,reportWeeks}).example.revisions[0].metrics;
}
let checks=0;
for(const settings of [input,{...input,headAbdomen:0,headFemur:0,residual:0,
 scannerModel:{...input.scannerModel,scanners:[1,2]}}]){
 const subsets=Array.from({length:64},(_,mask)=>snapshot(settings,mask));
 for(const [mask,metrics] of subsets.entries())for(const [m,stat] of metrics.entries()){
   assert.equal(stat.immediateWidth,subsets[63][m].width);
   let index=0;
   for(let bit=0;bit<6;bit++){
     const flag=1<<bit;
     if(!(mask&flag))continue;
     const absent=subsets[mask^flag][m];
     const o=stat.omissions[index++];
     assert.equal(o.metric,metrics[bit%3].metric);
     assert.equal(o.week,bit<3?22:26);
     assert.equal(o.width,absent.width);
     assert.ok(o.width>=stat.width-1e-9);
     if(settings.headAbdomen===0&&bit%3!==m)assert.ok(Math.abs(o.width-stat.width)<1e-9);
     checks++;
   }
   assert.equal(stat.omissions.length,index);
 }
}
console.log(checks,"single-reading removals matched separately simulated subsets");
