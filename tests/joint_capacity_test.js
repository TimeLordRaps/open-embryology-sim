"use strict";
const assert=require("node:assert/strict");
const {jointModels,modelReplay}=require("../src/joint_models");
const {jointBatch,jointCohortData}=require("../src/joint_cohort");
const {interval}=require("../src/velocity");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,spread:3,noise:3,
 headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8,...jointBatch(73,1)};

const {scanAllocation,scanPriority}=require("../src/joint_models");
const {jointUpdate}=require("../src/joint_update");
const transition={after:26,persistence:.8};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" differs from "+b);
for(const scanBudget of [-1,.5,2001,null])assert.throws(()=>jointModels({...base,scanBudget}),RangeError);
assert.equal(scanPriority([[1,3,5],[5,2,3],[2,2,1]]),9);
for(const k of [0,1,13,20]){
 const same=scanAllocation(Array(20).fill(1),k,18);
 assert.deepEqual(same.lottery,same.ranked);
 assert.equal(new Set(same.lottery).size,k);
 assert.deepEqual(scanAllocation(Array.from({length:20},(_,i)=>i),k,18).ranked,Array.from({length:k},(_,i)=>20-i));
}
function audit(inputs,study){
 const {model,reading,anchor}=jointCohortData(inputs);
 const visits=model.linked.map(({week},j)=>model.paths.map(path=>({week,sizes:path[j].map(reading)})));
 const cap=study.capacity;
 const observed=[];
 // Build no-slot predictions directly from each filter's two-step future,
 // with no optional or target reading in the predictor input.
 for(const [i,path] of model.paths.entries()){
   const prefix=[anchor,...visits.slice(0,-2).map(v=>v[i])];
   const params={step:inputs.step,persistence:inputs.persistence,spread:inputs.spread,noise:inputs.noise,
     headAbdomen:inputs.headAbdomen,headFemur:inputs.headFemur,residual:inputs.residual};
   const forecasts=study.candidates.map(persistence=>jointUpdate({...params,persistence,scans:prefix,now:prefix.at(-1).week}).future);
   const ranges=study.example.rows[0].fixed.map((_,m)=>forecasts.map(f=>f[0].updated[m].mean));
   const priority=ranges.reduce((s,v)=>s+(Math.max(...v)-Math.min(...v)),0);
   const dummy={week:cap.targetWeek,sizes:[0,0,0]};
   const absent=modelReplay(params,[...prefix,dummy]).at(-1);
   for(const [k,f] of forecasts.entries())assert.deepEqual(absent.predictions[k],f[1].updated.map(x=>x.mean));
   const present=modelReplay(params,[...prefix,visits.at(-2)[i],dummy]).at(-1);
   observed.push({id:i+1,priority,absent:absent.automatic,present:present.automatic,target:path.at(-1)});
 }
 const ranked=observed.slice().sort((a,b)=>b.priority-a.priority).slice(0,cap.budget).map(x=>x.id);
 assert.deepEqual(ranked,cap.selected.ranked);
 for(const key of ["ranked","lottery","all","none"]){
   const selected=new Set(cap.selected[key]);
   if(cap.selected[key])assert.equal(selected.size,cap.budget);
   for(const [m,result] of cap.results.entries()){
     const sum=observed.reduce((s,x)=>s+Math.abs(x.target[m]-(key==="all"||selected.has(x.id)?x.present:x.absent)[m]),0);
     close(result[key],sum/study.count);
     close(result.all,study.weeks.at(-1).metrics[m].automatic);
     close(result.expectedLottery,result.none+(result.all-result.none)*cap.budget/study.count);
   }
 }
}
for(let batch=1;batch<=5;batch++){
 const settings={...base,...jointBatch(73,batch),scanBudget:500};
 const stable=jointModels(settings);
 const shift=jointModels({...settings,transition});
 if(batch===1)audit({...settings,transition},shift);
 assert.deepEqual(stable.capacity.selected.lottery,shift.capacity.selected.lottery);
 for(const [name,study] of [["stable",stable],["shift",shift]]){
   const values=study.capacity.results.map(a=>[a.change,a.all-a.none].map(x=>x.toFixed(4)).join("/"));
   console.log(batch,name,values.join(" "));
 }
}
