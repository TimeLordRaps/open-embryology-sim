"use strict";
const {interval}=require("./velocity");
const {makeCases}=require("./allocation_interval_calibration");
const {patterns}=require("./allocation_cohort_replay");
const {balanceSamples,learnAfterRelease,scoreLearning}=require("./allocation_learning_queue");
const source=require("../fixtures/allocation_cohort_replay.json");
const worlds=[["reference",.5,1],["reversal",-.8,1],["independent",0,1],["persistent",.8,1],["wide",.5,1.5]];

// Paired retrospective outcomes only. Reuse the standardized innovation
// inferred from the simulator's unobserved fourth size, never in fitting.
function target(c,p,scale){
 if(c.persistence!==.5||!Number.isFinite(p)||Math.abs(p)>1||!Number.isFinite(scale)||scale<=0)
   throw RangeError("Invalid stress assumptions");
 const [,a,b,d]=c.weeks;
 return c.outcome.map((y,j)=>{
   const metric=c.fits[0].metrics[j].metric;
   const prev=interval(metric,a,b),next=interval(metric,b,d);
   const x=c.history[2][j];
   const z=((x-c.history[1][j])/(b-a)-prev.mean)/prev.spread;
   const base=((y-x)/(d-b)-next.mean)/next.spread;
   const fresh=(base-c.persistence*z)/Math.sqrt(1-c.persistence**2);
   return x+(d-b)*(next.mean+scale*next.spread*(p*z+Math.sqrt(1-p*p)*fresh));
 });
}

function build(count=12){
 const report=require("./cohort_calibration").setup().report;
 const profiles=Object.fromEntries(["earlier","later"].map(k=>[k,require("./allocation_staffing").profileReport(report,k)]));
 const plans=patterns(),rows=[];
 function seed(block,batch,i){
   const m=source.manifest[(block-1)*40+(batch-1)*8+i];
   if(m.block!==block||m.batch!==batch||m.i!==i)throw Error("Seed order mismatch");
   return {seed:m.seed,noiseSeed:(m.noise-Math.imul(i+16,0x27d4eb2d))>>>0};
 }
 for(let cohort=1;cohort<=count;cohort++){
   const cases=makeCases(profiles,[3*cohort-2,3*cohort-1,3*cohort],[0],[1,2],seed,true);
   for(const factor of [1,2]){
     const fits=cases.map(c=>c.fits.find(f=>f.factor===factor));
     const schedules=plans.map(({bookings,weight})=>{
       const alt=balanceSamples(bookings,cases.map(c=>c.i),Array(10).fill(1));
       return {weight,runs:[bookings,alt].map(b=>learnAfterRelease(fits,b))};
     });
     const noLearning=learnAfterRelease(fits,[]);
     for(const [world,p,scale] of worlds){
       const errors=cases.map((c,i)=>{
         const y=target(c,p,scale);
         if(world==="reference"&&y.some((x,j)=>Math.abs(x-c.outcome[j])>1e-9))throw Error("Reference mismatch");
         return y.map((x,j)=>Math.abs(x-fits[i].metrics[j].mean));
       });
       const raw=scoreLearning(noLearning,errors);
       const scores=[0,0],covered=[0,0];
       for(const {weight,runs} of schedules)runs.forEach((r,j)=>{
         const s=scoreLearning(r,errors);
         scores[j]+=weight*s.interval;covered[j]+=weight*s.covered;
       });
       const n=raw.n*plans.reduce((s,r)=>s+r.weight,0);
       if(world==="reference"){
         const prior=source.results.find(r=>r.scope==="original"&&r.cohort===cohort&&r.factor===factor).trials[0];
         if(n!==prior.n||scores.some((v,j)=>Math.abs(v-prior.scores[j])>1e-6||covered[j]!==prior.covered[j]))
           throw Error("Frozen forecast scores changed");
       }
       rows.push({cohort,factor,world,p,scale,n,scores,covered,raw,absolute:errors.flat().reduce((a,b)=>a+b,0)/raw.n});
     }
   }
 }
 return rows;
}
module.exports={target,worlds,build};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_growth_stress.json"),JSON.stringify(build()));
