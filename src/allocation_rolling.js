"use strict";
const {baselineSamples}=require("./allocation_ensemble");
const {prepare,schedule,delayed}=require("./allocation_sequential");

// Generate retrospective outcomes once per case. Keep these draws separate
// from the samples used to fit each forecast with its visible reports.
function createReplay(study,readings,count=1024){
 const {inputs,weeks}=study;
 const samples=visible=>baselineSamples(inputs,weeks,visible,count);
 const full=samples(readings);
 const worlds=full.worlds();
 const filters=new Map();
 function filter(ids){
   const key=ids.join(",");
   if(!filters.has(key)){
     const visible=readings.map((row,i)=>row.map((x,j)=>ids.includes(3*i+j)?x:null));
     const {columns,visits}=ids.length===6?full:samples(visible);
     filters.set(key,prepare(columns,visits,inputs.noise));
   }
   return filters.get(key);
 }
 return (late,follow)=>{
   if(follow.length!==late.visits.length||follow.some((row,i)=>row.length!==3||
      row.some(w=>!Number.isInteger(w)||w<late.visits[i].week)))throw RangeError("Invalid rolling schedule");
   const frozen=late.initial.flatMap((w,i)=>w<=late.due?[i]:[]);
   const scenarios={};
   for(const {id,truth} of worlds){
     const cache=new Map();
     function score(ids,include){
       const key=JSON.stringify([ids,include]);
       if(!cache.has(key)){
         const f=filter(ids);
         const plan=f.map((model,j)=>schedule([model],follow.map(row=>include?row[j]:null))[0]);
         cache.set(key,delayed(f,plan,truth,full.errors));
       }
       return cache.get(key);
     }
     const visits=late.visits.map(({week,hospital},k)=>{
       const ids=late.initial.flatMap((w,i)=>w<hospital?[i]:[]);
       const metrics=[0,1,2].map(j=>{
         const joint=score(ids,true)[j][k];
         if(joint.week!==week)throw Error("Visit mismatch");
         return {frozen:score(frozen,false)[j][k].updated,lateOnly:score(ids,false)[j][k].updated,
           followOnly:score(frozen,true)[j][k].updated,both:joint.updated,used:joint.used,
           prediction:joint.example.prediction};
       });
       return {week,ids,metrics};
     });
     scenarios[id]=visits;
   }
   return {count,checkSeed:full.checkSeed,noiseSeed:full.noiseSeed,follow,visits:scenarios.baseline,scenarios};
 };
}
function compareQueues(observed,candidates,replayers){
 const cache=new Map(),runs=[];
 const timings=new Map(observed.outcomes.map(o=>[o.queueKey,o.latePaths]));
 function evaluate(queues){
   const indices={};
   for(const [key,paths] of timings){
     indices[key]=paths.map((id,i)=>{
       const late=observed.latePaths[id],queue=queues[key];
       if(queue.initial[i].some((w,n)=>w!==late.initial[n]))throw Error("Original releases changed");
       const follow=queue.cases[i].map(row=>row.map(t=>t.gestationalRelease));
       const signature=JSON.stringify([id,follow]);
       if(!cache.has(signature)){
         const run=JSON.stringify(follow)===JSON.stringify(late.rolling.follow)?
           late.rolling:replayers.get(i)(late,follow);
         cache.set(signature,runs.push(run)-1);
       }
       return cache.get(signature);
     });
   }
   return indices;
 }
 const selected=evaluate(observed.queues),alternate=evaluate(observed.alternateQueues);
 const fair=Object.values(observed.queues)[0].balance;
 const original=fair?alternate:selected;
 function audit(indices,all=false){
   const seen=new Set();
   let maximum=-Infinity,witness,comparisons=0;
   for(const [key,ids] of Object.entries(indices))for(const [person,id] of ids.entries()){
     const base=original[key][person],pair=base+","+id;
     if(seen.has(pair))continue;
     seen.add(pair);
     const a=runs[base],b=runs[id];
     if(a.checkSeed!==b.checkSeed||a.noiseSeed!==b.noiseSeed||a.count!==b.count)throw Error("Unmatched draws");
     const settings=all?Object.keys(b.scenarios):["baseline"];
     if(all&&(settings.length!==22||settings.some(id=>!a.scenarios[id])))throw Error("Incomplete growth scenarios");
     for(const assumption of settings)
     for(const [k,v] of b.scenarios[assumption].entries())for(const [metric,m] of v.metrics.entries()){
       const old=a.scenarios[assumption][k].metrics[metric],delta=m.both-old.both;
       if(!Number.isFinite(delta)||m.frozen!==old.frozen||m.lateOnly!==old.lateOnly)
         throw Error("Inconsistent original evidence");
       comparisons++;
       if(delta>maximum){
         maximum=delta;
         witness={assumption,key,person,metric,week:v.week,original:old.both,revised:m.both};
       }
     }
   }
   if(!comparisons)throw Error("Empty rolling audit");
   return {maximum,witness,comparisons};
 }
 observed.rollingSchedules={runs,selected,alternate,original,fullAudit:audit(fair?selected:alternate),stressAudit:audit(fair?selected:alternate,true)};
 function evaluateCandidate(c){
   c.rollingIndices=evaluate(c.queues);
   c.rollingAudit=audit(c.rollingIndices);
   c.rollingStressAudit=audit(c.rollingIndices,true);
   if(c.expected){
     if(c.expected[0]!==c.rollingAudit.maximum||c.expected[1]!==c.rollingStressAudit.maximum)
       throw Error("Combined longitudinal bounds disagree with replay");
     delete c.expected;
   }
 }
 candidates.forEach(evaluateCandidate);
 return evaluateCandidate;
}
module.exports={createReplay,compareQueues};
