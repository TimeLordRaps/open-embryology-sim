"use strict";
const assert=require("node:assert/strict");
const {mixture,compile}=require("../src/observation_mixture");
const {weights,intervalScore}=require("../src/observation_weights");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const study=JSON.parse(html.split("const weightStudy=")[1].split(";")[0]);
assert.deepEqual(study.weights,weights);
assert.equal(new Set([...study.seeds.flat(),73103,48571]).size,12);
assert.equal(intervalScore(2,6,7),14);
assert.equal(intervalScore(2,6,1),14);
assert.equal(intervalScore(2,6,4),4);
const s={anchor:{week:18,sizes:[149,125,26]},step:6,noise:3,spread:3,persistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed:73};
const input=[217,196,43,276,259,56].map((value,i)=>({value,week:i<3?24:30,metric:i%3}));
const predict=compile(s,input.map(x=>({...x,value:0})));
for(const w of Object.values(weights)){
 const direct=mixture(s,input,w);
 for(let m=0;m<3;m++){
   const v=predict(input.map(x=>x.value),m,w);
   for(const k of ["mean","low","high"])assert(Math.abs(v[k]-direct[m][k])<1e-7);
 }
}
assert.throws(()=>mixture(s,input,[0,0,0,0]),RangeError);
for(const batch of study.batches)for(const state of Object.values(batch))for(const metric of state)for(const r of Object.values(metric)){
 assert(r.width>0&&r.hits.length===4&&r.score.length===4);
 assert(r.hits.every(x=>Number.isInteger(x)&&x>=0&&x<=2000));
 assert(r.score.every(x=>Number.isFinite(x)&&x>=r.width));
}
console.log("Weights, interval penalties, direct forecasts and batch checks passed");
