"use strict";
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {thirdManifest}=require("./allocation_adaptive_width");
const {run}=require("./allocation_retention_trend");
const assert=require("node:assert/strict");
function populations(){
 const prior=[require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source,require("../fixtures/allocation_retention_trend.json").source];
 return Array.from({length:8},(_,i)=>{
   const source=thirdManifest("retention-replication-v1/"+i,prior.flat());
   prior.push(source);
   return {id:i+7,source};
 });
}
function aggregate(rows,compare=false){
 const groups=new Map(),seen=new Set();
 for(const r of rows){
   const {pattern,direction,every,outage}=r;
   const key=JSON.stringify([pattern,direction,every,outage]);
   const identity=JSON.stringify([key,r.cohort,r.j,r.start]);
   assert.ok(!seen.has(identity));seen.add(identity);
   if(!groups.has(key))groups.set(key,{pattern,direction,every,outage,n:0});
   const g=groups.get(key);
   g.n+=20;
   if(compare){
     g.reset??={interval:0,width:0,covered:0,reverted:0};
     for(const f of Object.keys(g.reset)){
       assert.ok(Number.isFinite(r.reset[f]));
       g.reset[f]+=r.reset[f];
     }
   }
   for(const k of ["base","spread","week","trend"]){
     g[k]??={interval:0,width:0,covered:0};
     for(const f of Object.keys(g[k])){
       assert.ok(Number.isFinite(r[k][f]));
       g[k][f]+=r[k][f];
     }
   }
 }
 assert.equal(groups.size,24);
 for(const g of groups.values())assert.equal(g.n,2160);
 return [...groups.values()];
}
async function build(){
 const queue=populations(),result=[];
 async function consume(){
   while(queue.length){
     const item=queue.shift();
     const groups=await new Promise((resolve,reject)=>{
       const worker=new Worker(__filename,{workerData:item.source});
       let data;
       worker.once("message",v=>data=v);
       worker.once("error",reject);
       worker.once("exit",code=>code||!data?reject(Error("Incomplete population")):resolve(data));
     });
     result.push({...item,groups});
     console.log("Evaluated population",item.id);
   }
 }
 await Promise.all(Array.from({length:4},consume));
 assert.equal(result.length,8);
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_retention_replication.json"),JSON.stringify(result.sort((a,b)=>a.id-b.id)));
}
module.exports={populations,aggregate};
if(require.main===module){
 if(isMainThread)build().catch(e=>{console.error(e);process.exitCode=1;});
 else parentPort.postMessage(aggregate(run(12,workerData).rows));
}
