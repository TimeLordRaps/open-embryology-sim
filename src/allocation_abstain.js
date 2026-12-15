"use strict";
const {setup}=require("./cohort_calibration");
const {profileReport,referenceTable}=require("./allocation_staffing");
const {evaluateOffset}=require("./allocation_holdout");
const {sources}=require("./allocation_replication");
const {measurements}=require("./growth");
const fs=require("node:fs");
const path=require("node:path");

// The screen receives neither the injected shift nor an outcome.
function screen(predicted,observed){
 const complete=a=>Array.isArray(a)&&a.length===3&&Array.from(a).every(Number.isFinite);
 if(!complete(predicted)||!complete(observed))return {status:"UNKNOWN",reason:"Incomplete readings",score:null};
 const residuals=observed.map((x,i)=>x-predicted[i]);
 if(!complete(residuals))return {status:"UNKNOWN",reason:"Invalid residual",score:null};
 const score=Math.abs([...residuals].sort((a,b)=>a-b)[1]);
 return {residuals,score,status:score>3?"UNKNOWN":"UNFLAGGED"};
}
function run(){
 const {report}=setup();
 const profiles=Object.fromEntries(["earlier","later"].map(key=>[key,profileReport(report,key)]));
 const blocks=[83,84];
 const vectors=[0,-3,3,-4,4,-5,5].map(x=>[x,x,x]).concat([[3,-3,0],[3,3,-3],[0,0,5]]);
 const rows=[];
 for(const block of blocks){
   const series=evaluateOffset(profiles,referenceTable(),block,vectors);
   for(const {batch,profile,records} of series.trials){
     records.forEach((r,slot)=>{
       for(const {offset,trajectory:t} of r.scans){
         const observed=r.readings[1].map((x,i)=>x+offset[i]);
         const decision=screen(r.predicted,observed);
         if(t.status!=="EVALUATED"||t.buffered?.status!=="EVALUATED"||t.m!==1024)throw Error("Missing comparison");
         rows.push({block,batch,profile,slot,name:r.name,seed:r.seed,checkSeed:r.checkSeed,
           first:r.readings[0],predicted:r.predicted,observed,decision,offset,hits:t.buffered.hits});
       }
     });
   }
 }
 const summary=vectors.map(offset=>{
   const group=rows.filter(r=>r.offset===offset);
   if(group.length!==80)throw Error("Incomplete group");
   const missed=group.filter(r=>r.hits<820&&r.decision.status==="UNFLAGGED").length;
   const falseAlarms=group.filter(r=>r.hits>=820&&r.decision.status==="UNKNOWN").length;
   return {offset,failed:group.filter(r=>r.hits<820).length,missed,falseAlarms};
 });
 console.log(summary);
 return {blocks,vectors,measurements,rows,summary,sources:sources()};
}
if(require.main===module)fs.writeFileSync(path.join(__dirname,"allocation_abstain.json"),JSON.stringify(run())+"\n");
module.exports={screen};
