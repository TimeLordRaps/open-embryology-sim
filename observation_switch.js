"use strict";
const {build,transfer}=require("./observation_shift");
const {modes}=require("./observation_replay");
const scenarios={
 stable:[[.5,1,0],"continued"],
 sustained:[[.5,1,10],"continued"],
 ended:[[.5,1,10],"ended"],
 started:[[.5,1,10],"started"],
 variable:[[.5,1.5,0],"continued"],
 reversed:[[-.5,1,0],"continued"]
};
function experiment(blend=false){
 const seeds=Array.from({length:40},(_,i)=>(blend?810047:610031)+i*103);
 const {rows,draws}=build(seeds);
 const size=rows.length/seeds.length,holdoutStart=50,records=[];
 for(let i=0;i<seeds.length;i+=2){
   const pair=rows.slice(i*size,(i+2)*size);
   for(const mode of modes)for(const [name,[scenario,regime]] of Object.entries(scenarios)){
     for(const weight of [1,2,3])for(const review of [10,25,50]){
       const r=transfer(pair,size,mode,"all",scenario,size,regime,review,weight,holdoutStart);
       if(r.selected.n!==size-holdoutStart||r.models[0].selection.n!==review)throw Error("Incomplete pair");
       if(blend&&r.blended.n!==r.selected.n)throw Error("Unmatched scores");
       records.push({pair:i/2,mode,name,weight,review,choice:r.models[0].selection.choice,
         baseline:r.original.intervalScore,selected:r.selected.intervalScore,covered:r.selected.covered,
         ...(blend?{blended:r.blended.intervalScore,blendCovered:r.blended.covered,shares:r.models[0].shares}:{})});
     }
   }
 }
 return {seeds,draws,size,holdoutStart,scenarios,records};
}
module.exports={experiment};
if(require.main===module)console.log(JSON.stringify(experiment(process.argv.includes("--blend"))));
