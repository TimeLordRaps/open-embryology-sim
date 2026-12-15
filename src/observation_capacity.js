"use strict";
const {study}=require("./observation_replay");
const {interleaveSites}=require("./observation_outage");
const {clusterRequests}=require("./observation_demand");
const {routeReports}=require("./observation_routing");
const labels=["Double intake","4 processing slots","16 stored per site","4 uploads per site","Uninterrupted links"];
function simulate(rows,scenario,mask){
 if(!Number.isInteger(mask)||mask<0||mask>=32)throw RangeError("Invalid bundle");
 const intake=scenario.intake*(mask&1?2:1);
 const link={isolated:mask&16?[]:[19,20],from:71,length:120,period:scenario.period,
   upload:mask&8?4:1,storage:mask&4?16:2,intake,reserve:intake/4,lend:true};
 const plan=routeReports(rows,[19,20],71,40,mask&2?4:2,scenario.policy,3,link);
 const delays=times=>times.map((t,i)=>t-i-1);
 const intakeWait=delays(plan.admitted),delivery=delays(plan.arrivals);
 return {mask,late:intakeWait.filter(x=>x>24).length,intakeMax:Math.max(...intakeWait),
   deliveryLate:delivery.filter(x=>x>24).length,deliveryMax:Math.max(...delivery),waiting:plan.reportSteps};
}
function minimal(plans,key){
 const passing=plans.filter(p=>p[key]===0);
 return passing.filter(p=>!passing.some(q=>q.mask!==p.mask&&(p.mask&q.mask)===q.mask));
}
function experiment(){
 const base=interleaveSites(study());
 const cases=require("./observation_deadline.json").records.filter(r=>r.deadline===24);
 return {labels,cases:cases.map(({site,start,policy,intake,period,witness,base:original})=>{
   const scenario={site,start,policy,intake,period};
   const rows=clusterRequests(base,site,start);
   const plans=Array.from({length:32},(_,mask)=>simulate(rows,scenario,mask));
   const baseline=plans[0];
   if(baseline.late!==original.late||baseline.intakeMax!==original.worst||baseline.waiting!==original.waiting)
     throw Error("Prior replay mismatch");
   // Local-only work cannot leave a disabled processor before step 111.
   const index=policy==="local"?rows.findIndex((r,i)=>i>=70&&i+1+24<111&&[19,20].includes(r.site)):-1;
   const blocked=index<0?null:{site:rows[index].site,request:index+1,due:index+25,earliest:111};
   return {...scenario,blocked,shortfall:witness?.shortfall??0,plans};
 })};
}
module.exports={simulate,minimal,experiment};
if(require.main===module){
 const fs=require("node:fs"),path=require("node:path");
 const file=ext=>path.join(__dirname,"observation_capacity."+ext);
 const page=ext=>path.join(__dirname,"..","pages","observation_capacity."+ext);
 const original=experiment();
 const backup=JSON.stringify(require("./observation_backup").backupExperiment(original.cases));
 fs.writeFileSync(path.join(__dirname,"observation_backup.json"),backup+"\n");
 const resilience=JSON.stringify(require("./observation_resilience").resilience(JSON.parse(backup)));
 fs.writeFileSync(path.join(__dirname,"observation_resilience.json"),resilience+"\n");
 const {enumerate,failureWeights,expectation}=require("./observation_probability");
 const probabilities=JSON.stringify(enumerate(JSON.parse(backup)));
 fs.writeFileSync(path.join(__dirname,"observation_probability.json"),probabilities+"\n");
 const {buildBudget,rankBudget,costFrontier}=require("./observation_budget");
 const budget=JSON.stringify(buildBudget(JSON.parse(backup),JSON.parse(probabilities)));
 fs.writeFileSync(path.join(__dirname,"observation_budget.json"),budget+"\n");
 const data=JSON.stringify(original);
 fs.writeFileSync(file("json"),data+"\n");
 fs.writeFileSync(page("html"),fs.readFileSync(page("template.html"),"utf8").replace("__WEIGHTS__",[failureWeights,expectation,rankBudget,costFrontier,require("./observation_robust").robustPlans,...Object.values(require("./observation_redundancy"))].join("\n")).replace("__BUDGET__",budget).replace("__PROBABILITIES__",probabilities).replace("__RESILIENCE__",resilience).replace("__BACKUP__",backup).replace("__DATA__",data).replace("__MINIMAL__",minimal.toString()));
}
