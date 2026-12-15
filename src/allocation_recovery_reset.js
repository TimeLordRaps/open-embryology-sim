"use strict";
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {thirdManifest}=require("./allocation_adaptive_width");
const {run}=require("./allocation_retention_trend");
const {aggregate}=require("./allocation_retention_replication");
const prior=require("../fixtures/allocation_retention_replication.json");
const assert=require("node:assert/strict");
function manifests(){
 const exclude=[require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source,require("../fixtures/allocation_retention_trend.json").source,...prior.map(p=>p.source)];
 return Array.from({length:4},(_,i)=>{
   const source=thirdManifest("recovery-reset-v1/"+i,exclude.flat());
   exclude.push(source);
   return {id:i+15,source};
 });
}
async function build(){
 const queue=[...manifests(),...prior],result=[];
 async function consume(){
   while(queue.length){
     const {id,source,groups:old}=queue.shift();
     const groups=await new Promise((resolve,reject)=>{
       const w=new Worker(__filename,{workerData:source});
       let data;
       w.once("message",x=>data=x);
       w.once("error",reject);
       w.once("exit",code=>code||!data?reject(Error("Incomplete population")):resolve(data));
     });
     if(old)assert.deepEqual(groups.map(({reset,...g})=>g),old);
     result.push({id,source,groups});
     console.log("Scored",id);
   }
 }
 await Promise.all(Array.from({length:4},consume));
 assert.equal(result.length,12);
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_recovery_reset.json"),JSON.stringify(result.sort((a,b)=>a.id-b.id)));
}
module.exports={manifests};
if(require.main===module){
 if(isMainThread)build().catch(e=>{console.error(e);process.exitCode=1;});
 else parentPort.postMessage(aggregate(run(12,workerData,true).rows,true));
}
