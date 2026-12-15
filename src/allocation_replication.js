"use strict";
const {setup}=require("./cohort_calibration");
const {profileReport,referenceTable}=require("./allocation_staffing");
const {evaluateOffset}=require("./allocation_holdout");
const {jointBatch}=require("./joint_cohort");
const {measurements}=require("./growth");
const fs=require("node:fs");
const crypto=require("node:crypto");
const path=require("node:path");

const blocks=[80,81,82];
const vectors=[-3,-1.5,0,1.5,3,-5,5].map(x=>[x,x,x]).concat([
 [3,-3,0],[-3,3,0],[0,0,3],[0,0,-3],[3,3,-3],[-3,-3,3]
]);
function sources(){
 const files=["allocation_replication.js","reference_data.js",...Object.keys(require.cache)
   .filter(f=>path.dirname(f)===__dirname).map(f=>path.basename(f))];
 return Object.fromEntries([...new Set(files)].sort().map(f=>[f,crypto.createHash("sha256").update(fs.readFileSync(path.join(__dirname,f))).digest("hex")]));
}
function replicate(){
 const {report}=setup();
 const profiles=Object.fromEntries(["earlier","later"].map(key=>[key,profileReport(report,key)]));
 const reference=referenceTable();
 const cases=[];
 for(const block of blocks){
   const series=evaluateOffset(profiles,reference,block,vectors);
   for(const {batch,profile,records} of series.trials){
     records.forEach((r,i)=>{
       const inputs=profiles[profile].schedules[0].results[i].study.inputs;
       const {noiseSeed}=jointBatch(inputs.seed,batch,block);
       const scans=r.scans.map(({offset,trajectory:t})=>{
         if(t.status!=="EVALUATED"||t.buffered?.status!=="EVALUATED"||t.m!==1024||
            t.buffered.required!==872||Math.min(...t.buffered.calibration)<872)
           throw Error("Incomplete trajectory replication");
         return {offset,buffered:t.buffered,symmetric:t.robust};
       });
       cases.push({block,batch,profile,slot:i,name:r.name,seed:r.seed,checkSeed:r.checkSeed,
         noiseSeed:(noiseSeed+Math.imul(inputs.noiseStream||0,0x27d4eb2d))>>>0,readings:r.readings,scans});
     });
   }
   console.log("Finished block",block);
 }
 const summary=vectors.map((offset,k)=>{
   const rows=cases.map(r=>r.scans[k]);
   const hits=rows.map(r=>r.buffered.hits);
   return {offset,passed:hits.filter(n=>n>=820).length,minimum:Math.min(...hits)/1024,
     coverage:hits.reduce((s,x)=>s+x,0)/(1024*rows.length),
     width:rows.reduce((s,x)=>s+x.buffered.width,0)/rows.length,
     symmetric:rows.filter(r=>r.symmetric.hits>=820).length};
 });
 return {blocks,measurements,count:1024,cases,summary,sources:sources()};
}
if(require.main===module){
 const result=replicate();
 console.table(result.summary.map(s=>[s.offset.join("/"),s.passed,s.symmetric,s.minimum.toFixed(4),s.coverage.toFixed(4)]));
 fs.writeFileSync(path.join(__dirname,"allocation_replication.json"),JSON.stringify(result)+"\n");
}
module.exports={replicate,sources};
