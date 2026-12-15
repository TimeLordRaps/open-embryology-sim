"use strict";
const assert=require("node:assert/strict");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const read=name=>JSON.parse(html.split("const "+name+"=")[1].split(";")[0]);
const {results,seeds}=read("adaptiveStudy");
assert.equal(new Set([...seeds.flat(),...read("weightStudy").seeds.flat()]).size,20);
let checked=0;
for(const profile of Object.values(read("profiles")))for(const item of Object.values(profile.weighted)){
 for(const [key,row] of Object.entries(item.adaptive)){
   assert(Math.abs(row.weights.reduce((a,b)=>a+b)-1)<1e-12);
   if(["prior","updated"].includes(key)){
     assert(row.weights.every(w=>Math.abs(w-1/3)<1e-12));
     assert.deepEqual(row.equal,row.adaptive);
   }
   for(const interval of row.adaptive)assert(interval.low<interval.high);
   checked++;
 }
}
for(const [start,group] of Object.entries(results))for(const [key,batches] of Object.entries(group)){
 assert.equal(batches.length,5);
 for(const batch of batches)for(const m of batch){
   if(["prior","updated"].includes(key))assert.deepEqual(m.equal,m.adaptive);
   for(const [width,hits,score,changed,other] of Object.values(m)){
     assert(width>0&&score>=width&&other>=width);
     assert(hits>=0&&hits<=2000&&changed>=0&&changed<=2000);
     if(start==="0")assert.deepEqual([hits,score],[changed,other]);
   }
 }
}
console.log(checked,"adaptive states, uninformative evidence and zero-change controls passed");
const {branchModel}=require("../src/observation_adaptive");
const {individualGrowth,growthInterval}=require("../src/individual_growth");
const base={anchor:{week:18,sizes:[149,125,26]},step:6,noise:3,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,seed:73};
for(const biasShare of [0,.5,.9])for(const mask of [0,1,2,3]){
 const settings={...base,biasShare};
 const obs=[217,196,43,276,259,56].map((value,i)=>({week:i<3?24:30,metric:i%3,value})).filter(v=>mask&(v.week===24?1:2));
 const values=obs.map(x=>x.value);
 const actual=branchModel(settings,obs)(values);
 const changed=branchModel({...settings,actualPersistence:-.8,transition:{after:30,persistence:.8}},obs)(values);
 assert.deepEqual(actual,changed);
 const direct=actual.candidates.flatMap(p=>[p,-p].map(end=>individualGrowth({...settings,persistence:p},[24,30,36],obs,false,{after:30,persistence:end}).updated.at(-1).sizes));
 for(const [key,q] of [["adaptive",0],["quarter",.25],["half",.5]]){
   const shares=actual.weights.flatMap(w=>[w*(1-q),w*q]);
   for(let m=0;m<3;m++){
     const expected=growthInterval(direct.map(x=>x[m].mean),direct.map(x=>(x[m].high-x[m].low)/2.5631031310892007),shares);
     for(const k of ["low","high"])assert(Math.abs(actual[key].intervals.sizes[m][k]-expected[k])<1e-7);
   }
 }
}
console.log("Direct branch fits and future isolation passed");
for(const name of ["equal","adaptive","quarter","half"]){
 const a=results["0.8"].both.map(b=>b[0][name]);
 console.log(name,a[0].map((_,i)=>(a.reduce((n,v)=>n+v[i],0)/(i%2?100:5)).toFixed(2)));
}
