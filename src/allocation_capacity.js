"use strict";
const {setup}=require("./cohort_calibration");
const {profileReport,referenceTable}=require("./allocation_staffing");
const {evaluateOffset}=require("./allocation_holdout");
const {scannerStudy}=require("./scanner_cohort");
const {sources}=require("./allocation_replication");
const {screen}=require("./allocation_abstain");
const fs=require("node:fs"),path=require("node:path");

// Allocation sees only earlier predictions and the visible second scan.
function allocate(visible,budget,policy){
 if(!Number.isInteger(budget)||budget<0||budget>8||visible.length!==8||
    !["nearest","order"].includes(policy))throw RangeError("Invalid batch or capacity");
 const ranked=visible.map(({predicted,observed},slot)=>({slot,...screen(predicted,observed)}))
   .filter(x=>x.status==="UNFLAGGED");
 if(policy==="nearest")ranked.sort((a,b)=>b.score-a.score||a.slot-b.slot);
 return ranked.slice(0,budget).map(x=>x.slot);
}
function evaluate(rows,budget,policy,mode){
 if(!["separate","shared"].includes(mode))throw RangeError("Invalid repeat condition");
 const selected=allocate(rows,budget,policy);
 const cases=rows.map((r,i)=>{
   const prior=screen(r.predicted,r.observed);
   const repeat=selected.includes(i)?screen(r[mode],r.observed):null;
   const warned=prior.status==="UNKNOWN"||repeat?.status==="UNKNOWN";
   return {selected:selected.includes(i),warned,failed:r.hits<820};
 });
 return {selected,cases,used:selected.length,misses:cases.filter(c=>!c.warned&&c.failed).length,
   alarms:cases.filter(c=>c.warned&&!c.failed).length};
}
function run(){
 const {report}=setup();
 const profiles=Object.fromEntries(["earlier","later"].map(key=>[key,profileReport(report,key)]));
 const blocks=[87,88],shifts=[0,-3,3,-4,4,-5,5],groups=[];
 for(const block of blocks){
   const series=evaluateOffset(profiles,referenceTable(),block,shifts.map(x=>[x,x,x]));
   for(const {batch,profile,records} of series.trials){
     const repeats=records.map((r,i)=>{
       const {inputs}=profiles[profile].schedules[0].results[i].study;
       if(inputs.noiseStream!==i)throw Error("Unexpected noise stream");
       return scannerStudy({...inputs,block,batch,noiseStream:i+8,reportWeeks:undefined}).example.revisions.at(-1).visible[1];
     });
     for(const [k,shift] of shifts.entries()){
       const rows=records.map((r,i)=>{
         const t=r.scans[k].trajectory;
         if(t.buffered?.status!=="EVALUATED"||t.m!==1024)throw Error("Missing outcome");
         return {name:r.name,seed:r.seed,checkSeed:r.checkSeed,predicted:r.predicted,observed:r.readings[1].map(x=>x+shift),
           separate:repeats[i],shared:repeats[i].map(x=>x+shift),hits:t.buffered.hits};
       });
       groups.push({block,batch,profile,shift,rows});
     }
   }
 }
 const results=[];
 for(const shift of shifts)for(const policy of ["nearest","order"])for(const mode of ["separate","shared"])for(let budget=0;budget<=8;budget++){
   const runs=groups.filter(g=>g.shift===shift).map(g=>evaluate(g.rows,budget,policy,mode));
   const sum=key=>runs.reduce((s,r)=>s+r[key],0);
   results.push({shift,policy,mode,budget,used:sum("used"),misses:sum("misses"),alarms:sum("alarms"),selected:runs.map(r=>r.selected)});
 }
 console.log(results.filter(r=>r.policy==="nearest"&&[0,2,8].includes(r.budget)&&[0,-5,5].includes(r.shift)).map(r=>[r.shift,r.mode,r.budget,r.used,r.misses,r.alarms]));
 return {blocks,shifts,groups,results,sources:sources()};
}
if(require.main===module)fs.writeFileSync(path.join(__dirname,"allocation_capacity.json"),JSON.stringify(run())+"\n");
module.exports={allocate,evaluate};
