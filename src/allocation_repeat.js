"use strict";
const {setup}=require("./cohort_calibration");
const {profileReport,referenceTable}=require("./allocation_staffing");
const {evaluateOffset}=require("./allocation_holdout");
const {scannerStudy}=require("./scanner_cohort");
const {sources}=require("./allocation_replication");
const {screen}=require("./allocation_abstain");
const fs=require("node:fs");
const path=require("node:path");

function compare(predicted,observed,repeat){
 return {prior:screen(predicted,observed),repeat:screen(repeat,observed)};
}
function run(){
 const {report}=setup();
 const profiles=Object.fromEntries(["earlier","later"].map(key=>[key,profileReport(report,key)]));
 const blocks=[85,86],shifts=[0,-3,3,-4,4,-5,5];
 const rows=[];
 for(const block of blocks){
   const series=evaluateOffset(profiles,referenceTable(),block,shifts.map(x=>[x,x,x]));
   for(const {batch,profile,records} of series.trials){
     records.forEach((r,slot)=>{
       const {inputs}=profiles[profile].schedules[0].results[slot].study;
       if(inputs.noiseStream!==slot)throw Error("Unexpected noise stream");
       const extra=scannerStudy({...inputs,block,batch,noiseStream:slot+8,reportWeeks:undefined}).example;
       if(extra.pathIndex!==0)throw Error("Unexpected example");
       const second=extra.revisions.at(-1).visible[1];
       for(const {offset,trajectory:t} of r.scans){
         const observed=r.readings[1].map((x,i)=>x+offset[i]);
         const shared=second.map((x,i)=>x+offset[i]);
         const {prior,repeat}=compare(r.predicted,observed,second);
         const common=compare(r.predicted,observed,shared).repeat;
         if(t.status!=="EVALUATED"||t.buffered?.status!=="EVALUATED"||t.m!==1024)throw Error("Missing outcome");
         rows.push({block,batch,profile,slot,name:r.name,seed:r.seed,checkSeed:r.checkSeed,
           first:r.readings[0],predicted:r.predicted,observed,second,shared,prior,repeat,common,shift:offset[0],hits:t.buffered.hits});
       }
     });
   }
 }
 const summary=shifts.map(shift=>{
   const group=rows.filter(r=>r.shift===shift);
   const failed=group.filter(r=>r.hits<820).length;
   const counts=method=>[group.filter(r=>r.hits<820&&r[method].status==="UNFLAGGED").length,
     group.filter(r=>r.hits>=820&&r[method].status==="UNKNOWN").length];
   return {shift,failed,prior:counts("prior"),repeat:counts("repeat"),common:counts("common")};
 });
 console.log(JSON.stringify(summary));
 return {blocks,shifts,rows,summary,sources:sources()};
}
if(require.main===module)fs.writeFileSync(path.join(__dirname,"allocation_repeat.json"),JSON.stringify(run())+"\n");
module.exports={compare};
