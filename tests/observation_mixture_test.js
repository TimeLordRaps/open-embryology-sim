"use strict";
const assert=require("node:assert/strict");
const {jointCohortData}=require("../src/joint_cohort");
const {mixture}=require("../src/observation_mixture");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const result=JSON.parse(html.split("const mixture=")[1].split(";")[0]);
assert.deepEqual(result,require("../src/observation_mixture.json"));
const {ends,tables}=result;
assert.deepEqual(ends,[-.5,0,.5,.9]);
const settings={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:3,spread:3,persistence:.5,
 actualPersistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed:73103,noiseSeed:48571,actualNoise:3};
const {model,reading}=jointCohortData(settings);
const truth=ends.map(persistence=>jointCohortData({...settings,transition:{after:30,persistence}}).model.paths);
const obs=model.paths.map(()=>[]);
for(const j of [0,1])for(const [i,path] of model.paths.entries())
 path[j].forEach((v,metric)=>obs[i].push({week:24+6*j,metric,value:reading(v)}));
const summary=[0,1,2].map(()=>({width:0,hits:[0,0,0,0]}));
obs.forEach((x,i)=>{
 const v=mixture(settings,x);
 if(i<10)assert.deepEqual(v,mixture({...settings,actualPersistence:-.5,transition:{after:30,persistence:.9}},x));
 v.forEach(({low,high},m)=>{
   summary[m].width+=(high-low)/obs.length;
   truth.forEach((paths,k)=>{
     const y=paths[i][2][m];
     if(low<=y&&y<=high)summary[m].hits[k]++;
   });
 });
});
summary.forEach(({hits,width},m)=>{
 const scored=tables["0.5"]["3/0"]["3/0"].both[m];
 assert.deepEqual(hits,scored.hits);
 assert(Math.abs(width-scored.width)<1e-8);
});
console.log("Direct mixture fits",summary);
