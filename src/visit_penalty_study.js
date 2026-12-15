"use strict";
// Descriptive comparisons only. Forecast targets within a batch share paths.
const {jointCohort,jointBatch,visitDecisions}=require("./joint_cohort");
const inputs={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,
 spread:3,noise:3,headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,
 actualPersistence:.5,visitResources:[2,3,4,1,6],stressNoise:7,stressPersistence:-.4};
function study(batches,multipliers,record){
  const totals=multipliers.map(multiplier=>({multiplier,targets:0,negative:0,noReadings:0,
   improved:0,worsened:0,originalGain:0,minimumGain:0}));
  for(const batch of batches){
   const result=jointCohort({...inputs,...batch});
   for(const t of totals){
     const rows=visitDecisions({...result,inputs:{...result.inputs,visitPenalty:t.multiplier}});
     for(const row of rows)for(const {metric,robust,penalized:p} of row.metrics){
       if(record)record({batch,issued:row.issued,week:row.week,metric,
         multiplier:t.multiplier,mask:p.mask,score:p.score,gains:{...p.gains},minimum:p.testMinimum});
       t.targets++;
       t.negative+=Number(p.testMinimum < -1e-10);
       t.noReadings+=Number(p.mask===0);
       t.improved+=Number(p.testMinimum-robust.testMinimum>=1e-10);
       t.worsened+=Number(robust.testMinimum-p.testMinimum>=1e-10);
       t.originalGain+=p.gains.original;
       t.minimumGain+=p.testMinimum;
     }
   }
  }
  for(const t of totals){
   t.originalGain/=t.targets;
   t.minimumGain/=t.targets;
  }
  return totals;
}
const block=id=>Array.from({length:5},(_,i)=>jointBatch(73,i+1,id));
module.exports={inputs,block,study};
if(require.main===module)console.log(JSON.stringify(study(block(0),[0,1,2,4])));
