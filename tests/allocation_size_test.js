"use strict";
const assert=require("node:assert/strict");
const {measurements}=require("../src/growth");
const {compareSize}=require("../src/allocation_size");
const reference=Object.fromEntries(measurements.map(m=>[m,{rows:[[24,0,100],[28,0,120],[32,0,150]]}]));
const run={
 visits:[120,150].map((size,k)=>({week:28+4*k,metrics:[size+5,size-5,size].map(mean=>({mean}))})),
 truth:[[[122,128],[110,120],[118,122]],[[146,164],[140,150],[145,155]]]
};
const readings=[110,90,100];
const snapshot=structuredClone(run);
const {visits,gains}=compareSize(run,24,readings,reference);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,[x,y].join(" vs "));
for(const [j,start] of readings.entries()){
 // Directly accumulate baseline increments, independently of offset storage.
 function path(x,y,g){
   const first=x+g*(start-100)/5;
   return [first,first+(y-x)+g*(first-120)/4];
 }
 for(const [f,g] of gains.entries()){
   const forecasts=path(...run.visits.map(v=>v.metrics[j].mean),g);
   for(const [w,h] of gains.entries()){
     const outcomes=[0,1].map(d=>path(...run.truth.map(t=>t[j][d]),h));
     forecasts.forEach((p,k)=>{
       const m=visits[k].metrics[j];
       near(m.forecasts[f],p);
       near(m.errors[w][f],(Math.abs(outcomes[0][k]-p)+Math.abs(outcomes[1][k]-p))/2);
     });
   }
 }
}
assert.deepEqual(run,snapshot);
const changed=structuredClone(run);
changed.truth[0][0][0]+=20;
const replay=compareSize(changed,24,readings,reference);
assert.deepEqual(replay.visits.map(v=>v.metrics.map(m=>m.forecasts)),visits.map(v=>v.metrics.map(m=>m.forecasts)));
assert.notDeepEqual(replay.visits[1].metrics[0].errors,visits[1].metrics[0].errors);
assert.throws(()=>compareSize(run,23,readings,reference),RangeError);
assert.throws(()=>compareSize(run,24,[null,90,100],reference),RangeError);
changed.truth[1][0].pop();
assert.throws(()=>compareSize(changed,24,readings,reference),RangeError);
console.log("Paired size trajectories, outcome isolation and malformed inputs passed");
const {robustness}=require("../src/allocation_size");
const fixture=(errors,n=1)=>({gains,visits:Array.from({length:n},()=>({metrics:[{errors}]}))});
const a=fixture([[0,2,6],[4,2,0],[0,2,6]],4);
const b=fixture([[4,2,0],[0,2,6],[4,2,0]]);
const risk=robustness([a,b]);
assert.deepEqual(risk.shared.map(s=>s.worst.value),[2,2,3]);
assert.deepEqual(risk.mixed.map(s=>s.worst.value),[4,2,6]);
assert.deepEqual(risk.shared.map(s=>s.regret.value),[0,0,1]);
assert.deepEqual(risk.mixed.map(s=>s.regret.value),[4,2,6]);
assert.deepEqual(risk.mixed[0].regret.worlds,[1,0]);
assert.throws(()=>robustness([]),RangeError);
assert.throws(()=>robustness([fixture([[1,2,3]])]),RangeError);
assert.throws(()=>robustness([fixture([[1,2,3],[0,NaN,1],[1,2,3]])]),RangeError);
console.log("Equal case weights, conflicting outcomes, ties and malformed scores passed");
// A changed scan should affect the forecast alone. Reconstruct fixed
// outcomes from the original readings and check all three weights.
const shifted=readings.map(x=>x+3);
const shiftedRun=compareSize(run,24,shifted,reference,readings);
for(const [j,start] of readings.entries()){
 for(const [w,h] of gains.entries()){
   const paths=[0,1].map(d=>{
     const first=run.truth[0][j][d]+h*(start-100)/5;
     return [first,first+run.truth[1][j][d]-run.truth[0][j][d]+h*(first-120)/4];
   });
   for(const [k,visit] of shiftedRun.visits.entries()){
     const m=visit.metrics[j];
     for(const [f,prediction] of m.forecasts.entries()){
       near(m.errors[w][f],paths.reduce((sum,path)=>sum+Math.abs(path[k]-prediction),0)/2);
     }
   }
 }
 near(shiftedRun.visits[0].metrics[j].forecasts[2]-visits[0].metrics[j].forecasts[2],.6);
}
assert.throws(()=>compareSize(run,24,shifted,reference,[null,90,100]),RangeError);
console.log("Fixed outcomes under shifted measurements passed");
