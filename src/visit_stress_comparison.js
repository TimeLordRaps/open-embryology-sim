"use strict";
const {jointCohort,visitDecisions}=require("./joint_cohort");
const {inputs,block}=require("./visit_penalty_study");
const {checkSeeds}=require("./visit_penalty_evaluation");

// Fixed before scoring blocks 75 and 76. Each policy sees the same simulated histories.
const policies=[
 {name:"baseline",visitPenalty:.5,stressExtra:0},
 {name:"targeted",visitPenalty:.5,stressExtra:.5},
 {name:"uniform",visitPenalty:1,stressExtra:0}
];
function summarize(rows){
 const count=fn=>rows.filter(fn).length;
 const mean=fn=>rows.reduce((sum,r)=>sum+fn(r),0)/rows.length;
 return {targets:rows.length,negative:count(p=>p.testMinimum < -1e-10),
   combinedNegative:count(p=>p.gains.stress < -1e-10),noReadings:count(p=>!p.mask),
   minimumGain:mean(p=>p.testMinimum),originalGain:mean(p=>p.gains.original),
   meanLoss:mean(p=>Math.max(0,-p.testMinimum))};
}
function compare(){
 const batches=[...block(75),...block(76)];
 checkSeeds([0,71,72,73,74].flatMap(block).concat(batches));
 const tasks=[];
 for(const batch of batches){
   const result=jointCohort({...inputs,...batch});
   const decisions=policies.map(({visitPenalty,stressExtra})=>
     visitDecisions({...result,inputs:{...result.inputs,visitPenalty,stressExtra}}));
   decisions[0].forEach(({issued,week,metrics},i)=>metrics.forEach(({metric},m)=>{
     const task={batch,issued,week,metric};
     policies.forEach(({name},j)=>{
       const row=decisions[j][i];
       if(row.issued!==issued||row.week!==week||row.metrics[m].metric!==metric)throw Error("Unpaired target");
       task[name]=row.metrics[m].penalized;
     });
     tasks.push(task);
   }));
 }
 const totals=Object.fromEntries(policies.map(({name})=>[name,summarize(tasks.map(t=>t[name]))]));
 const paired={};
 for(const ref of ["baseline","uniform"]){
   const changes=tasks.map(t=>t.targeted.testMinimum-t[ref].testMinimum);
   paired[ref]={different:tasks.filter(t=>t.targeted.mask!==t[ref].mask).length,
     improved:changes.filter(x=>x>=1e-10).length,worsened:changes.filter(x=>x<=-1e-10).length};
 }
 return {inputs,policies,totals,paired,tasks};
}
module.exports={compare};
if(require.main===module)console.log(JSON.stringify(compare()));
