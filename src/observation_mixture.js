"use strict";
const assert=require("node:assert/strict");
const {individualGrowth,growthInterval,syntheticReadings}=require("./individual_growth");
const {jointCohortData}=require("./joint_cohort");
const ends=[-.5,0,.5,.9],weeks=[24,30,36],weights=ends.map(()=>.25);
const states=["prior","updated","laterOnly","both"];
const base={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:3,spread:3,persistence:.5,
 headAbdomen:.8,headFemur:.6,residual:.5,seed:73103,noiseSeed:48571};
function combine(means,sd,shares=weights){
 if(!Array.isArray(shares)||shares.length!==4||shares.some(v=>!Number.isFinite(v)||v<0)||Math.abs(shares.reduce((a,b)=>a+b,0)-1)>1e-12)throw RangeError("Invalid mixture weights");
 return {mean:means.reduce((a,b,i)=>a+b*shares[i],0),...growthInterval(means,sd,shares)};
}
function mixture(settings,obs,shares=weights){
 const components=ends.map(persistence=>individualGrowth(settings,weeks,obs,false,{after:30,persistence}).updated.at(-1).sizes);
 return [0,1,2].map(m=>combine(components.map(c=>c[m].mean),components.map(c=>(c[m].high-c[m].low)/(2*1.2815515655446004)),shares));
}
// For fixed covariance the conditional mean is affine in the readings.
// Recover coefficients using basis inputs, independently of the scored outcomes.
function compile(settings,pattern){
 const components=ends.map(persistence=>{
   const fit=obs=>individualGrowth(settings,weeks,obs,false,{after:30,persistence}).updated.at(-1).sizes;
   const origin=fit(pattern);
   const gains=pattern.map((_,j)=>fit(pattern.map((x,k)=>({...x,value:j===k?100:0}))).map((v,m)=>(v.mean-origin[m].mean)/100));
   return {origin,gains};
 });
 const deviations=[0,1,2].map(m=>components.map(c=>(c.origin[m].high-c.origin[m].low)/(2*1.2815515655446004)));
 return (values,m,shares=weights)=>combine(components.map(c=>{
   let mean=c.origin[m].mean;
   for(let i=0;i<values.length;i++)mean+=c.gains[i][m]*values[i];
   return mean;
 }),deviations[m],shares);
}
function evaluate(){
 const settings=[];
 for(const noise of [1,3,6])for(const biasShare of [0,.5,.9])settings.push({noise,biasShare,key:noise+"/"+biasShare});
 const tables={};
 for(const start of ends){
   const paths=ends.map(persistence=>jointCohortData({...base,actualPersistence:start,actualNoise:3,transition:{after:30,persistence}}).model.paths);
   const count=paths[0].length;
   assert.equal(count,2000);
   for(const path of paths.slice(1))for(let i=0;i<count;i++)assert.deepEqual(path[i].slice(0,2),paths[0][i].slice(0,2));
   const group=tables[start]={};
   for(const actualNoise of [1,3,6]){
     const input={...base,actualNoise,actualPersistence:start};
     const {reading}=jointCohortData(input);
     const samples=paths[0].map(truth=>({truth,visits:[]}));
     for(let j=0;j<2;j++)for(const s of samples)s.visits.push({sizes:s.truth[j].map(reading)});
     for(const generated of settings.filter(q=>q.noise===actualNoise)){
       const table=group[generated.key]={};
       for(const assumed of settings)table[assumed.key]={};
       for(const [mask,key] of states.entries()){
         const pattern=weeks.slice(0,2).flatMap((week,j)=>mask&(1<<j)?[0,1,2].map(metric=>({week,metric,value:0})):[]);
         const readings=syntheticReadings(samples,weeks,pattern,input,generated.biasShare);
         for(const assumed of settings){
           const predict=compile({...base,...assumed},pattern);
           table[assumed.key][key]=[0,1,2].map(m=>{
             let width=0;
             const hits=[0,0,0,0];
             for(let i=0;i<count;i++){
               const {low,high}=predict(readings[i].values,m);
               width+=high-low;
               for(let j=0;j<4;j++){
                 const y=paths[j][i][2][m];
                 if(low<=y&&y<=high)hits[j]++;
               }
             }
             return {width:width/count,hits};
           });
         }
       }
     }
   }
 }
 return {ends,tables};
}
module.exports={mixture,evaluate,compile};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"observation_mixture.json"),JSON.stringify(evaluate()));
