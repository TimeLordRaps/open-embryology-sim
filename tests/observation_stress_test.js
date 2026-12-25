"use strict";
const assert=require("node:assert/strict");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const read=name=>JSON.parse(html.split("const "+name+"=")[1].split(";")[0]);
const stress=read("stressStudy");
assert.deepEqual(stress[0].seeds,stress[1].seeds);
assert.equal(new Set([stress[0],read("adaptiveStudy"),read("weightStudy")].flatMap(x=>x.seeds.flat())).size,30);
let n=0;
for(const [index,study] of stress.entries()){
 for(const start of ["0.6","-0.6"]){
   for(const [key,batches] of Object.entries(study.results[start])){
     assert.equal(batches.length,5);
     for(const [i,batch] of batches.entries())for(const [metric,row] of batch.entries()){
       if(key==="prior")assert.deepEqual(row,stress[0].results[start].prior[i][metric]);
       if(key==="prior"||key==="updated")assert.deepEqual(row.equal,row.adaptive);
       for(const stats of Object.values(row)){
         assert.equal(stats.length,7);
         for(const j of [1,3,5]){
           assert(Number.isInteger(stats[j])&&stats[j]>=0&&stats[j]<=2000);
           assert(stats[j+1]>=stats[0]&&stats[0]>0);
           n++;
         }
       }
     }
   }
 }
 for(const name of ["equal","adaptive","quarter","half"]){
   const rows=study.results["0.6"].both.map(b=>b[0][name]);
   console.log(index,name,rows[0].map((_,i)=>(rows.reduce((n,row)=>n+row[i],0)/(i%2?100:5)).toFixed(2)).join(" "));
 }
}
console.log(n,"scenario cells checked");
const {correlatedReadings}=require("../src/observation_adaptive");
assert.equal(stress.length,6);
for(const study of stress)assert.deepEqual(study.seeds,stress[0].seeds);
const {jointCohortData}=require("../src/joint_cohort");
for(const actualNoise of [3,6]){
 const errors=[];
 for(const [seed,noiseSeed] of stress[0].seeds){
   const settings={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:3,spread:3,persistence:.5,
     actualNoise,actualPersistence:.6,headAbdomen:.8,headFemur:.6,residual:.5,seed,noiseSeed};
   const {model,reading}=jointCohortData(settings);
   const data=model.paths.map(()=>[]);
   for(let j=0;j<2;j++)model.paths.forEach((path,i)=>data[i].push(...path[j].map(reading)));
   for(const [k,share] of [0,.5,.9].entries()){
     const values=correlatedReadings(model.paths,data,settings,share);
     const sums=errors[k]??=Array(6).fill(0);
     values.forEach((v,i)=>{
       for(let m=0;m<3;m++){
         const a=(v[m]-model.paths[i][0][m])/actualNoise;
         const b=(v[m+3]-model.paths[i][1][m])/actualNoise;
         sums[m]+=(a*a+b*b)/20000;
         sums[m+3]+=a*b/10000;
         const expected=Math.sqrt(1-share)*((data[i][m]-model.paths[i][0][m])-(data[i][m+3]-model.paths[i][1][m]))/actualNoise;
         assert(Math.abs((a-b)-expected)<1e-10);
       }
     });
   }
 }
 errors.forEach((row,k)=>row.forEach((x,j)=>assert(Math.abs(x-(j<3?1:[0,.5,.9][k]))<.05)));
}
console.log("Marginal error, cross-visit covariance and cancellation checks passed");
