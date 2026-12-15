"use strict";
const {jointCohort}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const {checkSeeds}=require("./visit_penalty_evaluation");
const validate=process.argv.includes("--validate");
const batches=validate?[...block(79),...block(80)]:[...block(77),...block(78)];
checkSeeds([0,71,72,73,74,75,76,...(validate?[77,78]:[])].flatMap(block).concat(batches));
const settings={...inputs,sequenceBudget:10};
function describe(plan){
 const errors=plan.visits.flatMap(v=>v.metrics.map(m=>m.error));
 return {masks:plan.visits.map(v=>v.mask),spent:plan.spent,selectionError:plan.selectionError,
   testError:errors.reduce((a,b)=>a+b,0)/errors.length};
}
const rows=batches.map(batch=>{
 const {sequence}=jointCohort({...settings,...batch});
 const width=describe(sequence.optimal),accuracy=describe(sequence.accuracy);
 if(accuracy.selectionError>width.selectionError+1e-9||sequence.evaluated!==111)
   throw Error("Selection or feasible count mismatch");
 const gain=width.testError-accuracy.testError;
 if(!validate)return {batch,width,accuracy,gain};
 const selected=sequence.gate.choice==="accuracy"?accuracy:width;
 return {batch,width,accuracy,gain,gate:sequence.gate,selectedError:selected.testError,selectedGain:width.testError-selected.testError};
});
const mean=fn=>rows.reduce((sum,r)=>sum+fn(r),0)/rows.length;
console.log(JSON.stringify({settings,rows,summary:{
 ...(validate?{switches:rows.filter(r=>r.gate.choice==="accuracy").length,
   selectedError:mean(r=>r.selectedError),selectedGain:mean(r=>r.selectedGain),
   selectedImproved:rows.filter(r=>r.selectedGain>1e-10).length,
   selectedWorsened:rows.filter(r=>r.selectedGain< -1e-10).length}:{}),
 improved:rows.filter(r=>r.gain>1e-10).length,worsened:rows.filter(r=>r.gain< -1e-10).length,
 tied:rows.filter(r=>Math.abs(r.gain)<=1e-10).length,widthError:mean(r=>r.width.testError),
 accuracyError:mean(r=>r.accuracy.testError),meanGain:mean(r=>r.gain)}}));
