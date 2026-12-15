"use strict";
const {measurements}=require("./growth");

// Carry forward only the extra displacement. The additive path already
// includes every baseline increment and the shared random shocks.
function compareSize(run,week,readings,reference,outcomeStart=readings){
 const gains=[0,.5,1];
 const visits=run.visits.map(v=>({week:v.week,metrics:[]}));
 for(const [j,measurement] of measurements.entries()){
   const median=w=>reference[measurement].rows.find(r=>r[0]===w)?.[2];
   let previous=median(week),center=readings[j];
   const count=run.truth[0][j].length;
   if(!count||!Number.isFinite(center)||!Number.isFinite(outcomeStart[j]))throw RangeError("Missing starting size or outcomes");
   let draws=Array(count).fill(outcomeStart[j]);
   const states=gains.map(()=>({offset:0,extra:new Float64Array(count)}));
   for(const [k,v] of run.visits.entries()){
     const current=median(v.week);
     if(!(previous>0&&current>0&&Number.isFinite(current/previous)))throw RangeError("Invalid reference size");
     const ratio=current/previous-1;
     const outcomes=run.truth[k][j],forecast=v.metrics[j].mean;
     if(outcomes.length!==count)throw RangeError("Unpaired outcomes");
     const forecasts=states.map((s,i)=>{
       s.offset+=gains[i]*ratio*(center+s.offset-previous);
       return forecast+s.offset;
     });
     const errors=states.map((s,i)=>{
       const sums=gains.map(()=>0);
       for(let d=0;d<count;d++){
         s.extra[d]+=gains[i]*ratio*(draws[d]+s.extra[d]-previous);
         const value=outcomes[d]+s.extra[d];
         for(let f=0;f<gains.length;f++)sums[f]+=Math.abs(value-forecasts[f]);
       }
       if(!sums.every(Number.isFinite))throw RangeError("Invalid comparison");
       return sums.map(x=>x/count);
     });
     visits[k].metrics.push({measurement,previousMedian:previous,median:current,forecasts,errors});
     previous=current;
     center=forecast;
     draws=outcomes;
   }
 }
 return {gains,visits};
}
// Each case receives equal weight. For mixed outcomes the comparator
// still uses one forecast weight across the entire cohort.
function robustness(models){
 const indices=[0,1,2];
 const average=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
 if(!models.length)throw RangeError("Empty cohort");
 const matrices=models.map(model=>{
   const rows=model.visits.flatMap(v=>v.metrics);
   if(!rows.length||model.gains.join(",")!=="0,0.5,1"||
      rows.some(m=>m.errors.length!==3||m.errors.some(r=>r.length!==3||r.some(x=>!Number.isFinite(x)||x<0))))
     throw RangeError("Incomplete size comparison");
   return indices.map(w=>indices.map(f=>average(rows.map(m=>m.errors[w][f]))));
 });
 function score(tables,mixed){
   function extreme(f,against){
     const diff=(t,w)=>t[w][f]-(against===null?0:t[w][against]);
     const pick=values=>values.indexOf(Math.max(...values));
     const worlds=mixed?tables.map(t=>pick(indices.map(w=>diff(t,w)))):
       tables.map(()=>pick(indices.map(w=>average(tables.map(t=>diff(t,w))))));
     return {value:average(tables.map((t,i)=>diff(t,worlds[i]))),worlds,against};
   }
   return indices.map(f=>{
     const regret=indices.map(g=>extreme(f,g)).reduce((a,b)=>a.value>=b.value?a:b);
     return {worst:extreme(f,null),regret};
   });
 }
 return {individual:matrices.map(t=>score([t],false)),shared:score(matrices,false),mixed:score(matrices,true)};
}
module.exports={compareSize,robustness};
