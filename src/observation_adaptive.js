"use strict";
const assert=require("node:assert/strict");
const {jointCohortData}=require("./joint_cohort");
const {adaptiveGrowth,individualGrowth,growthInterval}=require("./individual_growth");
const {intervalScore}=require("./observation_weights");
const weeks=[24,30,36];
// The two branches share the same likelihood through the last observed week.
function branchModel(settings,pattern){
 const predict=adaptiveGrowth({...settings,retention:1},weeks,pattern);
 const models=[-.8,0,.8].flatMap(p=>[p,-p].map(end=>{
   const fit=j=>individualGrowth({...settings,persistence:p},weeks,
     pattern.map(({week,metric},k)=>({week,metric,value:k===j?100:0})),false,
     {after:30,persistence:end}).updated.at(-1).sizes;
   const origin=fit(-1);
   const gains=pattern.map((_,j)=>fit(j).map((x,m)=>(x.mean-origin[m].mean)/100));
   return {origin,gains};
 }));
 const sd=[0,1,2].map(m=>models.map(c=>(c.origin[m].high-c.origin[m].low)/(2*1.2815515655446004)));
 return values=>{
   const result=predict(values);
   const means=sd.map((_,m)=>models.map(c=>values.reduce((a,v,j)=>a+v*c.gains[j][m],c.origin[m].mean)));
   for(const [key,q] of [["quarter",.25],["half",.5]]){
     const w=result.weights.flatMap(v=>[v*(1-q),v*q]);
     result[key]={intervals:{sizes:means.map((a,m)=>growthInterval(a,sd[m],w))}};
   }
   return result;
 };
}
function adaptiveCase(settings,obs){
 const {weights,equal,adaptive,quarter,half}=branchModel(settings,obs)(obs.map(x=>x.value));
 return {weights,equal:equal.intervals.sizes,adaptive:adaptive.intervals.sizes,quarter:quarter.intervals.sizes,half:half.intervals.sizes};
}
function correlatedReadings(paths,data,settings,share){
 if(![0,.5,.9].includes(share))throw RangeError("Unknown shared variance");
 if(!share)return data;
 const samples=paths.map((truth,i)=>({truth,visits:[{sizes:data[i].slice(0,3)},{sizes:data[i].slice(3)}]}));
 const pattern=[24,30].flatMap(week=>[0,1,2].map(metric=>({week,metric})));
 return require("./individual_growth").syntheticReadings(samples,weeks,pattern,settings,share).map(x=>x.values);
}
function adaptiveStudy(stress=false,actualNoise=3,share=0,noise=3,biasShare=0){
 if(![3,6].includes(noise)||![0,.5,.9].includes(biasShare))throw RangeError("Invalid forecast error settings");
 if(![3,6].includes(actualNoise))throw RangeError("Unknown error scale");
 const seeds=stress?[[91267,81311],[47137,25423],[35023,86243],[94687,48239],[11657,37747]]:[[87541,18119],[14759,38861],[68111,91321],[76403,81799],[51329,26141]];
 const results={};
 for(const start of (stress?[-.6,.6]:[-.8,0,.8])){
   const group=results[start]={};
   for(const [seed,noiseSeed] of seeds){
     const settings={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:3,spread:3,persistence:.5,
       actualNoise,actualPersistence:start,headAbdomen:.8,headFemur:.6,residual:.5,seed,noiseSeed,retention:1};
     const {model,reading}=jointCohortData(settings);
     const paths=model.paths;
     const futures=[paths,...(stress?[start/3,-start/3]:[-start]).map(persistence=>
       jointCohortData({...settings,transition:{after:30,persistence}}).model.paths)];
     assert.equal(paths.length,2000);
     const data=paths.map(()=>[]);
     for(let j=0;j<2;j++)for(const [i,path] of paths.entries()){
       for(const alternative of futures.slice(1))assert.deepEqual(path[j],alternative[i][j]);
       data[i].push(...path[j].map(reading));
     }
     const observed=correlatedReadings(paths,data,settings,share);
     for(const [mask,key] of ["prior","updated","laterOnly","both"].entries()){
       const indices=[0,1,2,3,4,5].filter(k=>mask&(k<3?1:2));
       const predict=branchModel({anchor:settings.anchor,step:6,noise,biasShare,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,seed:73},indices.map(k=>({week:k<3?24:30,metric:k%3})));
       const batch=Array.from({length:3},()=>Object.fromEntries(["equal","adaptive","quarter","half"].map(n=>[n,Array(1+2*futures.length).fill(0)])));
       for(const [i,values] of observed.entries()){
         const prediction=predict(indices.map(k=>values[k]));
         for(const name of ["equal","adaptive","quarter","half"])for(let m=0;m<3;m++){
           const {low,high}=prediction[name].intervals.sizes[m];
           const row=batch[m][name];
           row[0]+=(high-low)/paths.length;
           for(const [k,future] of futures.entries()){
             const y=future[i][2][m];
             row[1+2*k]+=Number(y>=low&&y<=high);
             row[2+2*k]+=intervalScore(low,high,y)/paths.length;
           }
         }
       }
       (group[key]??=[]).push(batch);
     }
   }
 }
 return {seeds,results};
}
function corrections(){
 const rows={};
 for(const share of [0,.5,.9])for(const scale of [3,6]){
   const row=rows[scale+"/"+share]={};
   for(const noise of new Set([3,scale]))for(const biasShare of new Set([0,share])){
     if(noise===3&&biasShare===0)continue;
     row[noise+"/"+biasShare]=adaptiveStudy(true,scale,share,noise,biasShare);
   }
 }
 return rows;
}
module.exports={corrections,correlatedReadings,branchModel,adaptiveCase,adaptiveStudy};
