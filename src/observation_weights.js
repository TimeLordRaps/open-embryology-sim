"use strict";
const assert=require("node:assert/strict");
const {compile}=require("./observation_mixture");
const {jointCohortData}=require("./joint_cohort");
const weights={Fixed:[0,0,1,0],Equal:[.25,.25,.25,.25],Reversal:[.7,.1,.1,.1],Persistence:[.1,.1,.1,.7]};
const ends=[-.5,0,.5,.9];
const seeds=[[18023,67103],[35089,52691],[89431,24379],[63211,96149],[45337,78203]];
function intervalScore(low,high,y){
 return high-low+10*Math.max(low-y,y-high,0);
}
function batch([seed,noiseSeed]){
 const settings={anchor:{week:18,sizes:[149,125,26]},now:18,step:6,noise:3,spread:3,persistence:.5,
   actualNoise:3,actualPersistence:.5,headAbdomen:.8,headFemur:.6,residual:.5,seed,noiseSeed};
 const generators=ends.map(persistence=>jointCohortData({...settings,transition:{after:30,persistence}}));
 const paths=generators.map(g=>g.model.paths);
 const data=paths[0].map(()=>[]);
 assert.equal(data.length,2000);
 for(let j=0;j<2;j++)for(const [i,path] of paths[0].entries()){
   for(const other of paths.slice(1))assert.deepEqual(other[i][j],path[j]);
   data[i].push(...path[j].map(generators[0].reading));
 }
 const out={};
 for(const [mask,state] of ["prior","updated","laterOnly","both"].entries()){
   const indices=[0,1,2,3,4,5].filter(k=>mask&(k<3?1:2));
   const predict=compile(settings,indices.map(k=>({week:k<3?24:30,metric:k%3,value:0})));
   const values=data.map(row=>indices.map(k=>row[k]));
   out[state]=[0,1,2].map(m=>{
     const stats={};
     for(const [name,shares] of Object.entries(weights)){
       const row=stats[name]={width:0,hits:[0,0,0,0],score:[0,0,0,0]};
       for(const [i,v] of values.entries()){
         const {low,high}=predict(v,m,shares);
         row.width+=(high-low)/data.length;
         for(let k=0;k<4;k++){
           const y=paths[k][i][2][m];
           row.hits[k]+=Number(y>=low&&y<=high);
           row.score[k]+=intervalScore(low,high,y)/data.length;
         }
       }
     }
     return stats;
   });
 }
 return out;
}
function benchmark(){return {weights,seeds,ends,count:2000,batches:seeds.map(batch)};}
module.exports={benchmark,weights,intervalScore};
if(require.main===module){
 const b=benchmark();
 for(const name of Object.keys(weights)){
   const rows=b.batches.map(x=>x.both[0][name]);
   console.log(name,rows.reduce((s,r)=>s+r.width,0)/5,ends.map((_,i)=>rows.reduce((s,r)=>s+r.hits[i],0)/100),ends.map((_,i)=>rows.reduce((s,r)=>s+r.score[i],0)/5));
 }
}
