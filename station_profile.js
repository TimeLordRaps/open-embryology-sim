"use strict";
// Run with node station_profile.js [trusted baseline module]. Each solve gets a fresh worker.
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {resolve}=require("node:path");
const assert=require("node:assert/strict");
if(!isMainThread){
 const {adaptiveStation}=require(workerData);
 parentPort.postMessage("ready");
 parentPort.once("message",({mask,labels,marked,w})=>{
   const start=performance.now(),before=process.memoryUsage().arrayBuffers;
   let first,bytes,last;
   const frames=[];
   const result=adaptiveStation(mask,labels,[w,w,w],[24,24,144],2,marked,32,(step,mean)=>{
     if(!step){first=performance.now();bytes=process.memoryUsage().arrayBuffers-before}
     frames.push([step,mean[w**3/2+w/2]]);
     last=performance.now();
   });
   const {mean,...stats}=result;
   parentPort.postMessage({frames,stats,setup:first-start,advance:last-first,finish:performance.now()-last,bytes});
   // Hash after the timed reply so verification work is excluded.
   parentPort.postMessage(require("node:crypto").createHash("sha256").update(mean).digest("hex"));
 });
}else{
 async function trial(file,w){
   const n=w**3,labels=new Uint16Array(n),marked=new Uint8Array(n),mask=new Uint8Array(n).fill(1);
   for(let i=0;i<n;i++){
     const x=i%w;
     labels[i]=1+Number(x<w/2);
     marked[i]=Number(x===w/2||x===w/2-1);
   }
   const start=performance.now(),worker=new Worker(__filename,{workerData:file});
   return new Promise((accept,reject)=>{
     let ready,reply,elapsed;
     worker.on("error",reject);
     worker.on("exit",code=>{if(code||!reply?.digest)reject(Error("Incomplete worker"));else accept(reply)});
     worker.on("message",msg=>{
       if(msg==="ready"){
         ready=performance.now();
         worker.postMessage({mask,labels,marked,w},[mask.buffer,labels.buffer,marked.buffer]);
       }else if(!reply){
         elapsed=performance.now()-ready;
         reply={...msg,elapsed,startup:ready-start,overhead:elapsed-msg.setup-msg.advance-msg.finish};
       }else reply.digest=msg;
     });
   });
 }
 (async()=>{
   const files=[resolve("voxel_transport.js")];
   if(process.argv[2])files.unshift(resolve(process.argv[2]));
   for(const w of [16,32]){
     const rows=files.map(()=>[]);
     let reference;
     for(let round=0;round<6;round++){
       const order=files.map((_,i)=>i);
       if(round%2)order.reverse();
       for(const i of order){
         const row=await trial(files[i],w);
         const {frames,stats,digest}=row;
         assert.equal(frames.length,17);
         reference??={frames,stats,digest};
         assert.deepEqual({frames,stats,digest},reference);
         rows[i].push(row);
       }
     }
     rows.forEach((runs,i)=>{
       const medians={};
       for(const key of ["startup","setup","advance","finish","overhead","elapsed","bytes"]){
         const v=runs.map(r=>r[key]).sort((a,b)=>a-b);
         medians[key]=Number(((v[2]+v[3])/2).toFixed(2));
       }
       console.log(w,files[i],JSON.stringify(medians),reference.digest);
     });
   }
 })().catch(e=>{console.error(e);process.exitCode=1});
}
