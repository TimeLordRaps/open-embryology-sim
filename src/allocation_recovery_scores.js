"use strict";
const {jointBatch,jointCohortData}=require("./joint_cohort");
const {setup}=require("./cohort_calibration");
const {profileReport}=require("./allocation_staffing");

function scoreReading(m,y){
 if(![m.mean,m.low,m.high,y].every(Number.isFinite)||m.low>m.mean||m.mean>m.high)
   throw RangeError("Invalid forecast or outcome");
 const width=m.high-m.low,miss=Math.max(0,m.low-y,y-m.high);
 return {absolute:Math.abs(y-m.mean),covered:Number(miss===0),width,interval:width+10*miss};
}

// Regenerate outcomes after all fits have been made. Only grouped scores
// leave this function. No individual target enters a forecast or a booking.
function scoreRecovery(groups,records){
 const {report}=setup(),cache=new Map(),bins=new Map();
 const profiles=Object.fromEntries(["earlier","later"].map(key=>[key,profileReport(report,key)]));
 if(groups.length!==records.length)throw Error("Group count mismatch");
 for(const [i,g] of groups.entries()){
   if(records[i].length!==g.rows.length)throw Error("Case count mismatch");
   for(const [j,r] of records[i].entries()){
     const {inputs,weeks}=profiles[g.profile].schedules[0].results[j].study;
     const seeds=jointBatch(inputs.seed,g.batch,g.block);
     if(r.seed!==seeds.seed||g.rows[j].seed!==r.seed||r.visit!==weeks[2])throw Error("Case mismatch");
     const key=[g.block,g.batch,j].join("/");
     if(!cache.has(key)){
       const {model}=jointCohortData({...inputs,...seeds,scannerModel:undefined,
         now:inputs.anchor.week,actualNoise:inputs.noise,actualPersistence:inputs.persistence});
       cache.set(key,model.linked.slice(3).map(({week},k)=>({week,sizes:model.paths[0][k+3]})));
     }
     const targets=cache.get(key);
     for(const fit of ["original","separate","shared"]){
       const before=r[fit].filter(v=>v.week>r.visit),after=r.later[fit];
       if(!targets.length||before.length!==targets.length||after.length!==targets.length)
         throw Error("Target count mismatch");
       targets.forEach(({week,sizes},k)=>{
         if(week<=r.visit||before[k].week!==week||after[k].week!==week||
           before[k].updated.length!==3||after[k].updated.length!==3||sizes.length!==3)
           throw Error("Unmatched target");
         sizes.forEach((y,m)=>{
           const a=before[k].updated[m],b=after[k].updated[m];
           if(!a.metric||a.metric!==b.metric)throw Error("Measurement mismatch");
           const id=[g.shift,fit,week,a.metric].join("/");
           if(!bins.has(id))bins.set(id,{shift:g.shift,fit,week,metric:a.metric,n:0,before:{},after:{},worse:0});
           const bin=bins.get(id),old=scoreReading(a,y),next=scoreReading(b,y);
           bin.n++;
           if(next.absolute>old.absolute)bin.worse++;
           for(const [name,s] of [["before",old],["after",next]])
             for(const [field,x] of Object.entries(s))bin[name][field]=(bin[name][field]??0)+x;
         });
       });
     }
   }
 }
 return [...bins.values()];
}
module.exports={scoreReading,scoreRecovery};
if(require.main===module){
 const {groups}=require("../fixtures/allocation_capacity.json");
 const records=require("./allocation_recovery").buildRecovery(groups);
 process.stdout.write(JSON.stringify({records,scores:scoreRecovery(groups,records)}));
}
