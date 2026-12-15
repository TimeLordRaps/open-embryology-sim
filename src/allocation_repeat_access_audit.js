"use strict";
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const assert=require("node:assert/strict");
const {run}=require("./allocation_retention_trend");
const {aggregate}=require("./allocation_retention_replication");
const populations=require("../fixtures/allocation_recovery_reset.json").filter(p=>p.id>=15);
function auditPopulation({id,source,groups},count=12){
 const bins=new Map();
 function observe({pattern,direction,every,outage,i,completed,revert,original,chosen}){
   const stage=Math.min(2,completed);
   const key=[pattern,direction,every,outage,stage].join("/");
   if(!bins.has(key))bins.set(key,{pattern,direction,every,outage,stage,n:0,reverted:0,widened:0,extraWidth:0,addedCoverage:0,delta:0});
   const b=bins.get(key);
   b.n++;
   b.reverted+=+revert;
   b.widened+=+(chosen.width-original.width>1e-8);
   b.extraWidth+=chosen.width-original.width;
   b.addedCoverage+=chosen.covered-original.covered;
   b.delta+=chosen.interval-original.interval;
 }
 const replay=run(count,source,true,observe);
 if(count===12)assert.deepEqual(aggregate(replay.rows,true),groups);
 return {id,bins:[...bins.values()]};
}
module.exports={auditPopulation};
if(require.main===module){
 if(!isMainThread)parentPort.postMessage(auditPopulation(workerData));
 else Promise.all(populations.map(p=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename,{workerData:p});
   let result;
   w.once("message",data=>result=data);
   w.once("error",reject);
   w.once("exit",code=>code||!result?reject(Error("Incomplete audit")):resolve(result));
 }))).then(data=>{
   assert.equal(data.length,4);
   require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_repeat_access_audit.json"),JSON.stringify(data));
   console.log("Four populations reproduced and stratified");
 }).catch(e=>{console.error(e);process.exitCode=1;});
}
