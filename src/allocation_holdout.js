"use strict";
const {scannerStudy}=require("./scanner_cohort");
const {jointBatch}=require("./joint_cohort");
const {baselineSamples}=require("./allocation_ensemble");
const {compareSize,robustness}=require("./allocation_size");

// Rows are unshifted, minus three and plus three. Columns are the
// full sample, first half and second half of the same paired paths.
function stability(grid){
 if(!Array.isArray(grid)||grid.length!==3||!Array.from(grid).every(row=>Array.isArray(row)&&row.length===3&&
   Array.from(row).every(v=>Array.isArray(v)&&v.length===3&&Array.from(v).every(x=>Number.isFinite(x)&&x>=0))))
   throw RangeError("Expected nine complete nonnegative score triples");
 const checks=grid.map(row=>row.map(values=>{
   const [first,second]=[...values].sort((a,b)=>a-b);
   return {values,winner:first===second?null:values.indexOf(first),margin:second-first};
 }));
 const full=checks.map(row=>row[0].winner);
 const reasons=[];
 if(checks.flat().some(c=>c.winner===null))reasons.push("Tie");
 if(new Set(full.filter(x=>x!==null)).size>1)reasons.push("Shift");
 if(checks.some(row=>new Set(row.map(c=>c.winner).filter(x=>x!==null)).size>1))reasons.push("Path split");
 return {checks,reasons,status:reasons.length?"UNKNOWN":"STABLE",winner:reasons.length?null:full[0],
   margin:Math.min(...checks.flat().map(c=>c.margin))};
}
function adjustScan(predicted,observed){
 if(predicted.length!==3||observed.length!==3||![...predicted,...observed].every(Number.isFinite))
   throw RangeError("Three complete scan measurements required");
 const correction=observed.reduce((s,x,j)=>s+(x-predicted[j]),0)/6;
 return {correction,adjusted:observed.map(x=>x-correction)};
}

// A separate seed block keeps the experiment out of the original comparison.
function adaptiveScan(predicted,observed){
 adjustScan(predicted,observed);
 const differences=observed.map((x,j)=>x-predicted[j]);
 const correction=(Math.max(0,Math.min(...differences))+Math.min(0,Math.max(...differences)))/2;
 if(!Number.isFinite(correction))throw RangeError("Nonfinite shared difference");
 return {correction,adjusted:observed.map(x=>x-correction)};
}
function evaluateOffset(profiles,reference,block=74,vectors=null){
 const count=1024,adaptive=block===75,shifted=vectors!==null||[77,78,79].includes(block);
 const trials=[1,2,3,4,5].map(batch=>{
   const profile=batch%2?"earlier":"later";
   const records=profiles[profile].schedules[0].results.map(({study},i)=>{
     const {weeks}=study;
     const inputs={...study.inputs,block,batch,reportWeeks:undefined};
     const {seed}=jointBatch(inputs.seed,batch,inputs.block);
     const readings=scannerStudy(inputs).example.revisions.at(-1).visible;
     const {truth,checkSeed,columns}=baselineSamples({...inputs,seed},weeks,readings,count);
     function fit(second){
       const scans=[inputs.anchor,{week:weeks[0],sizes:readings[0]},{week:weeks[1],sizes:second}];
       return require("./joint_update").jointUpdate({...inputs,now:weeks[1],partial:true,scans});
     }
     const predicted=fit([null,null,null]).scannerScores.visits[1].readings.map(r=>r.scanner.mean);
     if(block===76||shifted){
       const {evaluateRange,trajectory}=require("./allocation_ranges");
       const scans=(vectors??(shifted?[-3,-1.5,0,1.5,3]:[0,-3,3])).map(offset=>{
         const observed=readings[1].map((x,j)=>x+(vectors?offset[j]:offset));
         const forecasts=[observed,adjustScan(predicted,observed).adjusted,adaptiveScan(predicted,observed).adjusted]
           .map(second=>fit(second).scannerForecast.future);
         const rows=forecasts[0].flatMap(({week,updated},t)=>updated.map(({metric},j)=>{
           const bounds=forecasts.map(f=>{
             if(f[t].week!==week||f[t].updated[j].metric!==metric)throw Error("Misaligned forecasts");
             return f[t].updated[j];
           });
           return {week,metric,...evaluateRange(bounds,truth[t][j])};
         }));
         // Fit only from the visible shifted readings. The unshifted check
         // paths are shared by all three comparisons.
         const training=offset?baselineSamples({...inputs,seed},weeks,[readings[0],observed],count).columns:columns;
         const alternatives=shifted?[-3,3].map(delta=>
           baselineSamples({...inputs,seed},weeks,[readings[0],observed.map(x=>x+delta)],count).columns):null;
         return {offset,rows,trajectory:trajectory(rows,training,truth,alternatives)};
       });
       return {name:profiles[profile].people[i].name,seed,checkSeed,readings,predicted,scans};
     }
     const sets=[truth,...[0,512].map(start=>truth.map(v=>v.map(x=>x.slice(start,start+512))))];
     function evaluate(second){
       const visits=fit(second).scannerForecast.future.map(v=>({week:v.week,metrics:v.updated}));
       return sets.map(paths=>{
         const model=compareSize({visits,truth:paths},weeks[1],second,reference,readings[1]);
         return robustness([model]).individual[0].map(s=>s.worst.value);
       });
     }
     const scans=[0,-3,3].map(offset=>{
       const observed=readings[1].map(x=>x+offset);
       const {correction,adjusted}=adjustScan(predicted,observed);
       const scan={offset,observed,correction,adjusted,original:evaluate(observed),candidate:evaluate(adjusted)};
       if(adaptive){
         scan.rule=adaptiveScan(predicted,observed);
         scan.adaptive=scan.rule.correction===0?scan.original:evaluate(scan.rule.adjusted);
       }
       return scan;
     });
     return {name:profiles[profile].people[i].name,seed,checkSeed,readings,predicted,scans,
       ...(adaptive?{adaptive:stability(scans.map(s=>s.adaptive))}:{}),
       original:stability(scans.map(s=>s.original)),candidate:stability(scans.map(s=>s.candidate))};
   });
   return {batch,profile,records};
 });
 const records=trials.flatMap(t=>t.records);
 if(shifted)return {block,count,trials,total:records.length,adjustments:[0,-3,3]};
 if(block===76)return {block,count,trials,total:records.length,scores:require("./allocation_ranges").summarizeRanges(records)};
 const scores=[0,-3,3].map((offset,k)=>{
   const errors=records.map(r=>r.scans[k]);
   const mean=key=>errors.reduce((s,r)=>s+r[key][0][1],0)/errors.length;
   return {offset,original:mean("original"),candidate:mean("candidate"),
     ...(adaptive?{adaptive:mean("adaptive"),changed:errors.filter(r=>r.rule.correction!==0).length,
       better:errors.filter(r=>r.adaptive[0][1]<r.original[0][1]).length,
       worse:errors.filter(r=>r.adaptive[0][1]>r.original[0][1]).length}:{}),
     improved:errors.filter(r=>r.candidate[0][1]<r.original[0][1]).length};
 });
 const stable=key=>records.filter(r=>r[key].status==="STABLE").length;
 return {block,count,trials,scores,total:records.length,...(adaptive?{adaptive:stable("adaptive")}:{}),original:stable("original"),candidate:stable("candidate")};
}
function evaluateHoldout(profiles,reference){
 const block=73,count=1024,fixedWeight=.5;
 const trials=[];
 for(const batch of [1,2,3,4,5]){
   const profile=batch%2?"earlier":"later";
   const report=profiles[profile];
   const records=report.schedules[0].results.map(({study},i)=>{
     const {weeks}=study;
     const inputs={...study.inputs,block,batch,reportWeeks:undefined};
     const seeds=jointBatch(inputs.seed,batch,block);
     const readings=scannerStudy(inputs).example.revisions.at(-1).visible;
     const sample=visible=>baselineSamples({...inputs,seed:seeds.seed},weeks,visible,count);
     const base=sample(readings);
     const grid=[];
     const models=[0,-3,3].map(offset=>{
       const visible=[readings[0],readings[1].map(x=>x+offset)];
       const visits=offset?sample(visible).visits:base.visits;
       // Only the forecast sees the shifted scan. Both the baseline paths
       // and the initial size for outcome feedback stay unshifted.
       const score=truth=>compareSize({visits,truth},weeks[1],visible[1],reference,readings[1]);
       const model=score(base.truth);
       const halves=[0,count/2].map(start=>score(base.truth.map(v=>v.map(x=>x.slice(start,start+count/2)))));
       grid.push([model,...halves].map(m=>robustness([m]).individual[0].map(s=>s.worst.value)));
       return model;
     });
     return {name:report.people[i].name,anchor:inputs.anchor,readings,seed:seeds.seed,
       noiseSeed:(seeds.noiseSeed+Math.imul(inputs.noiseStream||0,0x27d4eb2d))>>>0,
       checkSeed:base.checkSeed,models,stability:stability(grid)};
   });
   const scores=[0,-3,3].map((offset,k)=>{
     const {mixed,individual}=robustness(records.map(r=>r.models[k]));
     return {offset,mixed,individual};
   });
   trials.push({batch,profile,records,scores});
 }
 return {block,count,fixedWeight,trials,offsetStudy:evaluateOffset(profiles,reference),adaptiveStudy:evaluateOffset(profiles,reference,75),rangeStudy:evaluateOffset(profiles,reference,76),shiftStudy:evaluateOffset(profiles,reference,77),asymmetricStudy:evaluateOffset(profiles,reference,78),bufferStudy:evaluateOffset(profiles,reference,79)};
}
module.exports={evaluateOffset,evaluateHoldout,stability,adjustScan,adaptiveScan};
