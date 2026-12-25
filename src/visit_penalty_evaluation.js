"use strict";
const {inputs,block,study}=require("./visit_penalty_study");
const grid=Array.from({length:17},(_,i)=>i/4);
function choose(rows,limit){
 if(!Number.isFinite(limit)||limit<0||limit>1)throw RangeError("Expected a fraction between zero and one");
 const eligible=rows.filter(r=>r.targets>0&&r.negative/r.targets<=limit&&Number.isFinite(r.minimumGain));
 if(!eligible.length)throw RangeError("No penalty satisfies calibration limit");
 return eligible.sort((a,b)=>b.minimumGain-a.minimumGain||a.negative-b.negative||a.multiplier-b.multiplier)[0].multiplier;
}
function checkSeeds(batches){
 const seeds=batches.flatMap(b=>[b.seed,b.noiseSeed]);
 if(!seeds.every(v=>Number.isInteger(v)&&v>=0&&v<=4294967295)||new Set(seeds).size!==seeds.length)
   throw RangeError("Invalid or repeated growth or reading seed");
}
function evaluate(limit=.05,run=study,record){
 const calibration=block(0),evaluation=[...block(71),...block(72)];
 checkSeeds([...calibration,...evaluation]);
 const candidates=run(calibration,grid.slice());
 const multiplier=choose(candidates,limit);
 // Only the frozen multiplier and the unpenalized comparator see the new batches.
 const comparisons=[...new Set([0,multiplier])];
 const batches=evaluation.map(batch=>({batch,rows:run([batch],comparisons.slice(),record)}));
 const totals=comparisons.map(value=>{
   const rows=batches.map(b=>b.rows.find(r=>r.multiplier===value));
   const sum=fn=>rows.reduce((a,r)=>a+fn(r),0);
   const targets=sum(r=>r.targets),negative=sum(r=>r.negative);
   return {multiplier:value,targets,negative,rate:negative/targets,withinLimit:negative/targets<=limit,
     batchesWithinLimit:rows.filter(r=>r.negative/r.targets<=limit).length,
     noReadings:sum(r=>r.noReadings),improved:sum(r=>r.improved),worsened:sum(r=>r.worsened),
     minimumGain:sum(r=>r.minimumGain*r.targets)/targets,originalGain:sum(r=>r.originalGain*r.targets)/targets};
 });
 const retained=totals[0].minimumGain>0?totals.at(-1).minimumGain/totals[0].minimumGain:null;
 return {inputs,limit,calibration,candidates,multiplier,batches,totals,retained};
}
module.exports={choose,checkSeeds,evaluate};
if(require.main===module)console.log(JSON.stringify(evaluate()));
