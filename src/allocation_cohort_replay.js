"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {jointBatch}=require("./joint_cohort");
const {makeCases}=require("./allocation_interval_calibration");
const {simulate}=require("./allocation_queue");
const {chargeLearning,repeatDisruption,fillIdle,caseOrder,balanceSamples,learnAfterRelease,scoreLearning}=require("./allocation_learning_queue");

function patterns(){
 const groups=require("../fixtures/allocation_capacity.json").groups.filter(g=>g.shift===5);
 const settings={capacity:5,surge:4,budget:2,lag:1,mode:"separate",policy:"nearest",outage:1,notice:"surprise"};
 const unique=new Map();
 for(const demand of [2,3,5])for(const change of [-2,0,2])for(const outageDay of [2,3])
 for(const start of [5,6,7,8,9,10])for(const length of [1,2,3,4]){
   const base=simulate(groups,{...settings,demand,outageDay})[0];
   const plan=repeatDisruption(base,5,start,length,change);
   const bookings=fillIdle(plan,chargeLearning(plan,5,8,"renew",null,1),8).bookings;
   const key=JSON.stringify(bookings.map(b=>b.index));
   if(!unique.has(key))unique.set(key,{bookings,weight:0});
   unique.get(key).weight++;
 }
 return [...unique.values()];
}
function streams(seed,noise){
 return [seed,(seed^0x74ac392f)>>>0,(seed^0xd1593cab)>>>0,noise];
}
function replicate(count=12){
 const report=require("./cohort_calibration").setup().report;
 const profiles=Object.fromEntries(["earlier","later"].map(k=>[k,require("./allocation_staffing").profileReport(report,k)]));
 const used=new Set(),manifest=[],results=[],plans=patterns();
 for(let block=87;block<=99;block++)for(let batch=1;batch<=5;batch++){
   const entries=profiles[batch%2?"earlier":"later"].schedules[0].results;
   entries.forEach(({study},i)=>{
     const b=jointBatch(study.inputs.seed,batch,block);
     for(const k of [i,i+8,i+16])for(const x of streams(b.seed,(b.noiseSeed+Math.imul(k,0x27d4eb2d))>>>0))used.add(x);
   });
 }
 function fresh(block,batch,i){
   const digest=crypto.createHash("sha256").update(["recovery-replay-v1",block,batch,i].join("/")).digest();
   const seed=digest.readUInt32LE(0),noiseSeed=digest.readUInt32LE(4);
   const noise=(noiseSeed+Math.imul(i+16,0x27d4eb2d))>>>0;
   for(const x of streams(seed,noise)){
     if(used.has(x))throw Error("Repeated generator seed");
     used.add(x);
   }
   manifest.push({block,batch,i,seed,noise});
   return {seed,noiseSeed};
 }
 const announced=Array(10).fill(1);
 for(let cohort=1;cohort<=count;cohort++){
   const cases=makeCases(profiles,[3*cohort-2,3*cohort-1,3*cohort],[0],[1,2],fresh);
   for(const factor of [1,2]){
     const fits=cases.map(c=>{
       const fit=c.fits.find(f=>f.factor===factor);
       return {...fit,template:c.i,errors:fit.metrics.map((m,j)=>Math.abs(m.mean-c.outcome[j]))};
     });
     for(const scope of ["original","day","all"]){
       const trials=[];
       for(let seed=1;seed<=(scope==="original"?1:32);seed++){
         const ordered=scope==="original"?fits:caseOrder(seed,scope).map(i=>fits[i]);
         const labels=ordered.map(f=>f.template),errors=ordered.map(f=>f.errors);
         const scores=[0,0],covered=[0,0];
         let n=0;
         for(const {bookings,weight} of plans){
           const alt=balanceSamples(bookings,labels,announced);
           if(alt.some((b,i)=>b.day!==bookings[i].day||b.release!==bookings[i].release))
             throw Error("Booking schedule changed");
           for(const [j,s] of [bookings,alt].entries()){
             const result=scoreLearning(learnAfterRelease(ordered,s),errors);
             scores[j]+=weight*result.interval;covered[j]+=weight*result.covered;
             if(!j)n+=weight*result.n;
           }
         }
         trials.push({seed:scope==="original"?null:seed,n,scores,covered});
       }
       results.push({cohort,factor,scope,trials});
     }
   }
 }
 return {manifest,weights:plans.map(p=>p.weight),results};
}
module.exports={replicate,patterns};
if(require.main===module){
 const out=replicate();
 fs.writeFileSync(path.join(__dirname,"allocation_cohort_replay.json"),JSON.stringify(out));
 console.log(out.manifest.length,out.weights.length,out.results.length);
}
