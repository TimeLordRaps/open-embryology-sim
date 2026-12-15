"use strict";
const assert=require("node:assert/strict");
const {jointCohortData}=require("./joint_cohort");
const {individualGrowth,syntheticReadings,scoreGrowth}=require("./individual_growth");
function scenario(actualPersistence,transition=null){
 const weeks=[24,30,36];
 const base={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:3,spread:3,persistence:.5,actualPersistence,
   headAbdomen:.8,headFemur:.6,residual:.5,seed:73103,noiseSeed:48571};
 const settings=[];
 for(const noise of [1,3,6])for(const biasShare of [0,.5,.9])settings.push({noise,biasShare,key:noise+"/"+biasShare});
 const tables={};
 let count;
 for(const actualNoise of [1,3,6]){
   const input={...base,actualNoise,transition};
   const {model,reading}=jointCohortData(input);
   assert.deepEqual(model.linked.map(w=>w.week),weeks);
   const samples=model.paths.map(truth=>({truth,visits:[]}));
   count=samples.length;
   for(let j=0;j<2;j++)for(const sample of samples)sample.visits.push({sizes:sample.truth[j].map(reading)});
   for(const generated of settings.filter(x=>x.noise===actualNoise)){
     const table=tables[generated.key]={};
     for(const assumed of settings)table[assumed.key]={};
     table.matched={};
     for(const [mask,state] of ["prior","updated","laterOnly","both"].entries()){
       const pattern=weeks.slice(0,2).flatMap((week,j)=>mask&(1<<j)?[0,1,2].map(metric=>({week,metric,value:0})):[]);
       const observations=syntheticReadings(samples,weeks,pattern,input,generated.biasShare);
       const matched=individualGrowth({...base,...generated,persistence:actualPersistence},weeks,pattern,false,transition);
       table.matched[state]=scoreGrowth(matched,observations,samples).sizes;
       for(const assumed of settings){
         const prediction=individualGrowth({...base,...assumed},weeks,pattern,false);
         table[assumed.key][state]=scoreGrowth(prediction,observations,samples).sizes;
       }
     }
   }
 }
 return {count,tables};
}
function calibration(){
 const baseline=scenario(.5);
 const alternatives={};
 for(const p of [-.5,0,.9]){
   const result=scenario(p);
   assert.equal(result.count,baseline.count);
   alternatives[p]=result.tables;
 }
 const changes={};
 for(const start of [-.5,0,.5,.9])for(const end of [-.5,0,.5,.9]){
   if(start===end)continue;
   const result=scenario(start,{after:30,persistence:end});
   assert.equal(result.count,baseline.count);
   changes[start+"/"+end]=result.tables;
 }
 return {...baseline,alternatives,changes};
}
module.exports={calibration};
if(require.main===module){
 const {count,tables}=calibration();
 console.log(count);
 for(const key of Object.keys(tables))console.log(key,tables[key][key].both.map(v=>v.inside/count),tables[key]["1/0"].both[0].inside/count);
}
