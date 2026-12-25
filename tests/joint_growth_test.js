"use strict";
const assert=require("node:assert/strict");
const {jointGrowth,jointPathBand,jointBandHoldout,jointPersistenceStudy,jointMissingScan}=require("../src/joint_growth");
const {interval,scenarios}=require("../src/velocity");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,seed:73,step:4,persistence:0,spread:0,headAbdomen:.8,headFemur:.6,residual:.5};
const run=opts=>jointGrowth({...base,...opts});
for(const opt of [{residual:1.01},{headFemur:NaN},{headAbdomen:-2},{now:17},{anchor:{week:18,sizes:[149,null,26]}}])
 assert.throws(()=>run(opt),RangeError);
assert.equal(run({anchor:null}),null);
assert.equal(run({now:40}),null);
const trial=run();
assert.deepEqual(trial,run());
for(const fit of [trial,run({now:24,spread:[1,2,3],persistence:.7}),run({step:5}),run({step:6})]){
 const band=jointPathBand(fit),snapshot=JSON.stringify(band);
 const held=jointBandHoldout(fit,band);
 assert.equal(held.status,"SIMULATED");
 assert.deepEqual(held,jointBandHoldout(fit,band));
 assert.equal(JSON.stringify(band),snapshot);
 assert.equal(held.wholePaths+held.firstExit.reduce((s,r)=>s+r.count,0),2000);
 const next=(Math.imul(1664525,held.seeds[0])+1013904223)>>>0;
 for(const collision of [held.seeds[0],next])
   assert.equal(jointBandHoldout({...fit,seeds:[collision,...fit.seeds.slice(1)]},band).status,"UNKNOWN");
}
assert.deepEqual(trial.paths.map(p=>p.slice(2)),run({now:26}).paths);
const at24=run({now:24,anchor:{week:24,sizes:[217,196,43]},step:6});
const ignored=[{week:30,sizes:[1,2,3]},at24.inputs.anchor,{week:22,sizes:[1,null,3]}];
assert.equal(jointMissingScan(at24,ignored).status,"UNKNOWN");
const omitted=jointMissingScan(at24,[...ignored,base.anchor]);
assert.deepEqual(omitted,jointMissingScan(at24,[base.anchor]));
assert.deepEqual(omitted.visits.map(v=>v.week),[30,36]);
const short=run({now:36});
assert.deepEqual(jointPersistenceStudy(short,jointPathBand(short)).switches,[]);
for(const after of [26,30,34]){
 const reference=run({persistence:-.5});
 const changed=run({persistence:-.5,transition:{after,persistence:.9}});
 assert.equal(jointPersistenceStudy(changed,jointPathBand(changed)).status,"UNKNOWN");
 const boundary=(after-18)/4;
 const originalRates=rates(reference),changedRates=rates(changed);
 for(const [i,path] of changed.paths.entries()){
   assert.deepEqual(path.slice(0,boundary),reference.paths[i].slice(0,boundary));
   for(let j=boundary;j<path.length;j++)for(let m=0;m<3;m++){
     const innovation=(originalRates[i][j][m]+.5*originalRates[i][j-1][m])/Math.sqrt(.75);
     const expected=.9*changedRates[i][j-1][m]+Math.sqrt(.19)*innovation;
     assert(Math.abs(changedRates[i][j][m]-expected)<1e-10);
   }
 }
}
const unlinked=run({headAbdomen:0,headFemur:0,residual:0});
assert.deepEqual(unlinked.linked,trial.independent);
assert.deepEqual(unlinked.independent,unlinked.linked);
for(const [m,name] of trial.metrics.entries()){
 const rows=scenarios(name,[{week:18,observed:base.anchor.sizes[m]}],4,trial.seeds[m],0,0,null,
   (week,column)=>assert.deepEqual(column,unlinked.paths.map(p=>p[(week-18)/4-1][m])));
 assert.deepEqual(rows,unlinked.linked.map(w=>w.stats[m]));
}
function rates(r){
 return r.paths.map(path=>path.map((values,j)=>values.map((v,m)=>{
   const start=18+j*4;
   const prior=j?path[j-1][m]:base.anchor.sizes[m];
   const ref=interval(r.metrics[m],start,start+4);
   return ((v-prior)/4-ref.mean)/ref.spread;
 })));
}
const linked=run({persistence:.5}),draws=rates(linked);
const average=f=>draws.reduce((s,p)=>s+f(p),0)/draws.length;
const near=(x,y)=>assert.ok(Math.abs(x-y)<.10,x+" expected "+y);
for(let j=0;j<5;j++){
 for(let m=0;m<3;m++){
   near(average(p=>p[j][m]),0);
   near(average(p=>p[j][m]**2),1);
   if(j)near(average(p=>p[j][m]*p[j-1][m]),.5);
 }
 for(const [u,v,target] of [[0,1,.8],[0,2,.6],[1,2,.72]]){
   near(average(p=>p[j][u]*p[j][v]),target);
   if(j)near(average(p=>p[j][u]*p[j-1][v]),target*.5);
 }
 const w=linked.linked[j];
 assert.equal(w.above,linked.paths.filter(p=>p[j].every((v,m)=>v>w.stats[m].center)).length);
 assert.equal(w.inside,linked.paths.filter(p=>p[j].every((v,m)=>v>=w.stats[m].low&&v<=w.stats[m].high)).length);
}
for(const sign of [-1,1]){
 const options={headAbdomen:1,headFemur:sign,persistence:sign};
 const exact=run(options);
 assert.deepEqual(exact.paths,run({...options,residual:-1}).paths);
 for(const path of rates(exact))for(const [j,[h,a,f]] of path.entries()){
   assert.ok(Math.abs(h-a)<1e-10&&Math.abs(h-sign*f)<1e-10);
   assert.ok(Math.abs(h-sign**j*path[0][0])<1e-10);
 }
}
console.log("Week, independent and linked counts",trial.linked.map((w,j)=>[w.week,trial.independent[j].above,w.above]));
