"use strict";
const {study,block,inputs}=require("./visit_penalty_study");
const {evaluate,checkSeeds}=require("./visit_penalty_evaluation");
const scenarios=["original","growthOnly","noiseOnly","stress"];
const failed=x=>x < -1e-10;
const key=r=>[r.issued,r.week,r.metric].join("/");
function summarize(rows){
 const failures=rows.filter(r=>failed(r.minimum));
 const scenarioCounts=Object.fromEntries(scenarios.map(s=>[s,failures.filter(r=>failed(r.gains[s])).length]));
 return {tasks:rows.length,active:rows.filter(r=>r.mask!==0).length,negative:failures.length,
   worst:Math.min(...rows.map(r=>r.minimum)),lossSum:failures.reduce((a,r)=>a-r.minimum,0),scenarioCounts};
}
function profile(rows){
 const seen=new Set(),groups=new Map();
 for(const r of rows){
   const task=key(r),id=r.batch.seed+"/"+task;
   if(seen.has(id))throw Error("Duplicate batch and forecast target");
   seen.add(id);
   const values=scenarios.map(s=>r.gains[s]);
   if(!values.every(Number.isFinite)||Math.min(...values)!==r.minimum)throw Error("Invalid scenario gains");
   if(!groups.has(task))groups.set(task,[]);
   groups.get(task).push(r);
 }
 return {overall:summarize(rows),targets:Object.fromEntries([...groups].map(([task,group])=>[task,summarize(group)])),
   failures:rows.filter(r=>failed(r.minimum)).sort((a,b)=>a.minimum-b.minimum)};
}
function audit(){
 const scored=[];
 const report=evaluate(.05,study,r=>scored.push(r));
 const {multiplier}=report;
 const initial=profile(scored.filter(r=>r.multiplier===multiplier));
 if(initial.overall.negative!==report.totals.at(-1).negative||initial.overall.tasks!==report.totals.at(-1).targets)
   throw Error("Evaluation totals disagree");
 // Freeze the recurrence criterion before generating replication histories.
 const recurring=p=>Object.keys(p.targets).filter(k=>p.targets[k].negative>=3);
 const flagged=recurring(initial);
 const batches=[...block(73),...block(74)],fresh=[];
 checkSeeds([...report.calibration,...report.batches.map(b=>b.batch),...batches]);
 study(batches,[multiplier],r=>fresh.push(r));
 const replication=profile(fresh);
 for(const p of [initial,replication]){
   if(Object.keys(p.targets).length!==30||Object.values(p.targets).some(t=>t.tasks!==10))
     throw Error("Incomplete ten-batch comparison");
 }
 if(Object.keys(initial.targets).some(k=>!replication.targets[k]))throw Error("Target mismatch");
 const repeats=recurring(replication);
 return {inputs,multiplier,initial,replication,flagged,confirmed:flagged.filter(k=>repeats.includes(k)),
   newlyRecurring:repeats.filter(k=>!flagged.includes(k))};
}
module.exports={audit,profile};
if(require.main===module)console.log(JSON.stringify(audit()));
