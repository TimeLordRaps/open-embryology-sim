"use strict";
const assert=require("node:assert/strict");
const {jointCohortData}=require("../src/joint_cohort");
const {individualGrowth}=require("../src/individual_growth");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","pages","observation_replay.html"),"utf8");
const {count,tables,alternatives,changes}=JSON.parse(html.split("const calibration=")[1].split(";")[0]);
const profiles=JSON.parse(html.split("const profiles=")[1].split(";")[0]);
assert.equal(count,2000);
let checked=0;
assert.equal(Object.keys(changes).length,12);
assert.deepEqual(Object.keys(alternatives).sort(),["-0.5","0","0.9"]);
for(const [p,group] of Object.entries({...changes,...alternatives,"0.5":tables})){
for(const generated of Object.keys(profiles)){
 const matched=group[generated].matched;
 if(p==="0.5")assert.deepEqual(matched,group[generated][generated]);
 for(const scores of Object.values(matched))for(const v of scores)
   assert(Math.abs(v.inside/count-.8)<.05);
}
for(const generated of Object.keys(profiles))for(const assumed of Object.keys(profiles)){
 const scores=group[generated][assumed];
 assert.deepEqual(scores.prior,group["1/0"]["1/0"].prior);
 for(const [i,key] of ["prior","updated","laterOnly","both"].entries()){
   for(const [m,s] of scores[key].entries()){
     assert(Math.abs(s.width-profiles[assumed].widths[i][m])<1e-8);
     assert(s.inside>=0&&s.inside<=count&&Number.isFinite(s.absoluteError));
     if(p==="0.5"&&generated===assumed)assert(Math.abs(s.inside/count-.8)<.05);
     checked++;
   }
 }
}
}
// Directly fit each history for an independent-noise mismatch, bypassing cached gains.
const input={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:1,spread:3,persistence:.5,
 actualPersistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed:73103,noiseSeed:48571,actualNoise:6};
function direct(parameters,reference,hypothesis=null){
const {model,reading}=jointCohortData(parameters);
const scans=model.paths.map(()=>[]);
for(const j of [0,1])for(const [i,path] of model.paths.entries())
 path[j].forEach((x,metric)=>scans[i].push({week:24+6*j,metric,value:reading(x)}));
const hits=[0,0,0],errors=[0,0,0];
scans.forEach((obs,i)=>{
 const predicted=individualGrowth(parameters,[24,30,36],obs,false,hypothesis).updated.at(-1).sizes;
 predicted.forEach((v,m)=>{
   const actual=model.paths[i][2][m];
   if(v.low<=actual&&actual<=v.high)hits[m]++;
   errors[m]+=Math.abs(v.mean-actual);
 });
});
reference.both.forEach((s,m)=>{
 assert.equal(hits[m],s.inside);
 assert(Math.abs(errors[m]/count-s.absoluteError)<1e-8);
});
console.log(checked,"coverage cells checked. Direct fits reproduced",hits,"out of",count);
}
direct(input,tables["6/0"]["1/0"]);
for(const actualPersistence of [-.5,0,.9]){
 const group=alternatives[actualPersistence]["3/0"];
 for(const persistence of [.5,actualPersistence]){
   direct({...input,actualPersistence,persistence,actualNoise:3,noise:3},group[persistence===.5?"3/0":"matched"]);
 }
}

for(const [pair,table] of Object.entries(changes)){
 const [start,end]=pair.split("/").map(Number);
 const base={...input,actualNoise:3,noise:3,actualPersistence:start};
 const transition={after:30,persistence:end};
 const a=jointCohortData(base),b=jointCohortData({...base,transition});
 for(const [i,path] of a.model.paths.entries()){
   const other=b.model.paths[i];
   assert.deepEqual(path.slice(0,2),other.slice(0,2));
   for(let j=0;j<2;j++)assert.deepEqual(path[j].map(a.reading),other[j].map(b.reading));
   assert.notDeepEqual(path[2],other[2]);
 }
 if(start===.5){
   direct({...base,transition},table["3/0"]["3/0"]);
   direct({...base,transition},table["3/0"].matched,transition);
 }
}
console.log("Earlier paths and readings unchanged across all 12 paired transitions");
