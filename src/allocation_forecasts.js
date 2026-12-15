"use strict";
const {scannerStudy}=require("./scanner_cohort");

function trajectory(study,person,releases,scanLag=0,queue,comparison,variants){
 const {weeks,inputs}=study;
 const dates=[0,1].map(j=>releases.slice(j*3,j*3+3).map(w=>
   w===null?null:person.first+w-person.start));
 const {example}=scannerStudy({...inputs,reportWeeks:dates});
 const revisions=example.revisions.map(r=>{
   const week=person.start+r.week-person.first;
   const visible=r.visible.flat().map(Number.isFinite);
   if(visible.some((v,i)=>v!==(releases[i]!==null&&releases[i]<=week)))
     throw Error("Forecast visibility disagrees with report releases");
   const futures=require("./allocation_ensemble").ensemble(inputs,weeks,r,1024,scanLag,queue,comparison,variants);
   if(r.forecast.some((m,j)=>["mean","low","high"].some(k=>Math.abs(m[k]-futures.visits[0].metrics[j][k])>1e-7)))
     throw Error("Ensemble and scanner forecast disagree");
   return {futures,week,gestation:r.week,readings:r.visible.flat(),forecast:r.forecast};
 });
 return {name:person.name,target:weeks[2],releases,revisions};
}

// Isolate the original two scans. Never substitute a later simulated
// follow-up measurement for a pending report.
function lateReports(study,person,initial,due,readings){
 const {inputs,weeks}=study;
 if(initial.length!==6||initial.some((w,i)=>!Number.isInteger(w)||w<person.start+weeks[Math.floor(i/3)]-person.first))
   throw RangeError("Invalid original report week");
 const cache=new Map();
 function forecast(cutoff){
   const ids=initial.flatMap((w,i)=>w<=cutoff?[i]:[]);
   const key=ids.join(",");
   if(!cache.has(key)){
     const scans=[inputs.anchor,...weeks.slice(0,2).map((week,k)=>({week,
       sizes:[0,1,2].map(j=>ids.includes(k*3+j)?readings[k][j]:null)}))];
     const model=require("./joint_update").jointUpdate({...inputs,now:weeks[1],scans,partial:true}).scannerForecast;
     if(model.status!=="AVAILABLE")throw Error("Original scan forecast unavailable");
     cache.set(key,{ids,future:model.future});
   }
   return cache.get(key);
 }
 const frozen=forecast(due),visits=[];
 for(const [k,target] of frozen.future.entries()){
   const hospital=person.start+target.week-person.first;
   if(hospital<=due)throw Error("Projection precedes review");
   const current=forecast(hospital-1);
   visits.push({week:target.week,hospital,used:current.ids,added:current.ids.filter(i=>initial[i]>due),
     frozen:target.updated,updated:current.future[k].updated});
 }
 return {due,initial,visits};
}

function attachForecasts(report,observed,scanLag,paired){
 const cache=new Map(),paths=[],lateCache=new Map(),complete=new Map();
 const latePaths=[],replayers=new Map();
 const candidates=[...(observed.prefixes||[]),...(observed.subsets||[]),...(observed.transfers||[]),...(observed.shared||[])];
 for(const outcome of observed.outcomes){
   const due=outcome.weeks.at(-1).week;
   const dates=report.people.map(()=>Array(6).fill(null));
   const seen=new Set();
   for(const {week,tickets} of outcome.weeks)for(const t of tickets){
     if(!Number.isInteger(t)||t<0||t>=dates.length*6||seen.has(t))throw Error("Invalid weekly ticket");
     seen.add(t);
     if(week+scanLag<=due)dates[Math.floor(t/6)][t%6]=week+scanLag;
   }
   const initial=observed.queues?.[outcome.queueKey].initial;
   if(initial)outcome.latePaths=initial.map((row,i)=>{
     if(row.some((w,j)=>(w<=due?w:null)!==dates[i][j]))throw Error("Initial queue cutoff mismatch");
     const follow=observed.queues[outcome.queueKey].cases[i].map(v=>v.map(t=>t.gestationalRelease));
     const key=JSON.stringify([i,due,row,follow]);
     if(!lateCache.has(key)){
       const study=report.schedules[0].results[i].study;
       if(!complete.has(i))complete.set(i,scannerStudy({...study.inputs,reportWeeks:undefined}).example.revisions.at(-1).visible);
       const result=lateReports(study,report.people[i],row,due,complete.get(i));
       if(!replayers.has(i))replayers.set(i,require("./allocation_rolling").createReplay(study,complete.get(i)));
       result.rolling=replayers.get(i)(result,follow);
       lateCache.set(key,latePaths.push(result)-1);
     }
     return lateCache.get(key);
   });
   outcome.paths=dates.map((releases,i)=>{
     const queue=observed.queues?.[outcome.queueKey].cases[i].map(row=>row.map(t=>t.gestationalRelease));
     const comparison=paired?.get(outcome.queueKey).cases[i].map(row=>row.map(t=>t.gestationalRelease));
     const variants={},sources=[];
     const lookup=new Map([[JSON.stringify(queue),"queued"],[JSON.stringify(comparison),"paired"]]);
     for(const prefix of candidates){
       const dates=prefix.queues[outcome.queueKey].cases[i].map(row=>row.map(t=>t.gestationalRelease));
       const id=JSON.stringify(dates);
       if(!lookup.has(id)){
         const label="prefix"+(sources.length+1);
         variants[label]=dates;
         lookup.set(id,label);
       }
       sources.push(lookup.get(id));
     }
     const key=JSON.stringify([i,releases,queue,comparison,variants,sources]);
     if(!cache.has(key)){
       const study=report.schedules[0].results[i].study;
       const path=trajectory(study,report.people[i],releases,scanLag,queue,comparison,variants);
       if(sources.length)path.prefixSources=sources;
       cache.set(key,paths.push(path)-1);
     }
     return cache.get(key);
   });
 }
 observed.paths=paths;
 if(latePaths.length)observed.latePaths=latePaths;
 if(paired)observed.errorAudit=auditBalance(observed);
 for(const [i,prefix] of candidates.entries())prefix.audit=auditBalance(observed,i);
 observed.forecastScope="Synthetic first path of the configured batch. Revisions begin at visit two and use only results released through that week. Target is gestational week at visit three. Values and unadjusted model intervals are in millimetres. Blood affects scheduling only. Paths are indexed from zero. Each revision samples a joint Gaussian growth model conditional on visible readings. The first 12 draws are retained in visit then measurement order. The 10th, 50th and 90th percentiles apply separately per visit. Shared random draws across revisions allow comparison and do not identify a real future.";
 // Wait until dominated alternatives are removed and independent
 // combinations have been assembled. Keep sample arrays out of exports.
 return candidates=>require("./allocation_rolling").compareQueues(observed,candidates,replayers);

}
// A single decision for the entire queue avoids combining incompatible
// slot assignments from different cases or growth assumptions.
function auditBalance(observed,prefix=null){
 const seen=new Set();
 let maximum=-Infinity,witness,comparisons=0;
 for(const [pair,outcome] of observed.outcomes.entries()){
   const active=observed.queues[outcome.queueKey].balance;
   for(const index of outcome.paths){
     if(seen.has(index))continue;
     seen.add(index);
     const path=observed.paths[index];
     if(!path.revisions.length)throw Error("Missing revisions");
     for(const revision of path.revisions){
       const bands=revision.futures.bands,t=bands.interactions;
       const checks=[...bands.stresses,...t.pairs,...t.excluded,...bands.grid.switches];
       if(!checks.length)throw Error("Missing growth assumptions");
       for(const {id,followups} of checks){
         for(let j=0;j<3;j++){
           const a=(active?followups.paired:followups.queued)[j];
           const b=(prefix===null?(active?followups.queued:followups.paired):followups[path.prefixSources[prefix]])[j];
           if(!a.length||a.length!==b.length)throw Error("Unmatched forecasts");
           for(const [k,row] of a.entries()){
             const other=b[k];
             const original=row.updated,balanced=other.updated;
             const delta=balanced-original;
             if(row.week!==other.week||!Number.isFinite(delta))throw Error("Invalid paired errors");
             comparisons++;
             if(delta>maximum){
               maximum=delta;
               witness={pair,surge:outcome.surge,pause:outcome.pause,name:path.name,review:revision.week,
                 assumption:id,metric:j,visit:row.week,original,balanced};
             }
           }
         }
       }
     }
   }
 }
 if(!comparisons)throw Error("Empty comparison");
 return {comparisons,maximum,witness};
}
module.exports={lateReports,trajectory,attachForecasts,auditBalance};
