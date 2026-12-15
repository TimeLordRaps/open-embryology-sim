"use strict";
const {worlds,target}=require("./allocation_growth_stress");
const {interval}=require("./velocity");
const {makeCases}=require("./allocation_interval_calibration");
const {scoreReading}=require("./allocation_recovery_scores");
const {manifest}=require("../fixtures/allocation_cohort_replay.json");
const crypto=require("node:crypto");

function components(fit,week,j){
 const {mean,cov,week:start}=fit.posterior;
 const dt=week-start,ref=interval(fit.metrics[j].metric,start,week);
 return worlds.map(([,p,scale])=>{
   const d=dt*scale*ref.spread;
   const variance=cov[j][j]+2*d*p*cov[j][j+3]+d*d*(p*p*cov[j+3][j+3]+1-p*p);
   const center=mean[j]+dt*ref.mean+d*p*mean[j+3];
   if(!Number.isFinite(center)||!Number.isFinite(variance)||variance<=0)throw RangeError("Invalid growth component");
   return {mean:center,variance};
 });
}

// Standard normal cumulative probability, polynomial approximation.
function normal(z){
 const x=Math.abs(z),t=1/(1+0.2316419*x);
 const tail=Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)*t*(0.319381530+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
 return z<0?tail:1-tail;
}
function mix(models,logs){
 if(!models.length||models.length!==logs.length||!logs.every(Number.isFinite))throw RangeError("Invalid model weights");
 const max=Math.max(...logs),raw=logs.map(x=>Math.exp(x-max)),sum=raw.reduce((a,b)=>a+b,0);
 const weights=raw.map(x=>x/sum);
 const mean=models.reduce((s,m,i)=>s+weights[i]*m.mean,0);
 function quantile(q){
   let lo=Math.min(...models.map(m=>m.mean-9*Math.sqrt(m.variance)));
   let hi=Math.max(...models.map(m=>m.mean+9*Math.sqrt(m.variance)));
   for(let k=0;k<35;k++){
     const mid=(lo+hi)/2;
     const prob=models.reduce((s,m,i)=>s+weights[i]*normal((mid-m.mean)/Math.sqrt(m.variance)),0);
     if(prob<q)lo=mid;else hi=mid;
   }
   return (lo+hi)/2;
 }
 return {mean,low:quantile(.1),high:quantile(.9),weights};
}

// Day zero is the first case's third visit. Each new case enters one day
// later. Reports are read only after the fourth visit and its release delay.
function sequential(cases,mode='shared',weightsOnly=false){
 if(!['shared','population'].includes(mode))throw RangeError('Invalid learning model');
 const counts=worlds.map(()=>1);
 const logs=worlds.map(()=>0),pending=[];
 let used=0;
 return cases.map((c,day)=>{
   for(const prev of pending){
     if(prev.release===day){
       const y=prev.read();
       if(!Number.isFinite(y))throw RangeError("Invalid released report");
       const evidence=prev.models.map((m,i)=>{
         const v=m.variance+prev.noise**2;
         return logs[i]-.5*(Math.log(v)+(y-m.mean)**2/v);
       });
       if(mode==="shared")logs.splice(0,logs.length,...evidence);
       else{
         // Each report distributes one unit of evidence across all rules.
         const peak=Math.max(...evidence),mass=evidence.map(v=>Math.exp(v-peak));
         const sum=mass.reduce((a,b)=>a+b,0);
         mass.forEach((v,i)=>{counts[i]+=v/sum;logs[i]=Math.log(counts[i]);});
       }
       used++;
     }
   }
   if(c.release!==null){
     if(!Number.isInteger(c.release)||c.release<=day||!Number.isFinite(c.noise)||c.noise<=0)
       throw RangeError("Invalid release");
     pending.push(c);
   }
   if(weightsOnly){
     const peak=Math.max(...logs),mass=logs.map(v=>Math.exp(v-peak));
     const total=mass.reduce((a,b)=>a+b,0);
     return {weights:mass.map(v=>v/total),used};
   }
   return {...mix(c.models,logs),used};
 });
}
function observationError(seed,j){
 const bytes=crypto.createHash("sha256").update("fourth-scan/"+seed+"/"+j).digest();
 const u=i=>(bytes.readUInt32LE(i)+.5)/4294967296;
 return Math.sqrt(-2*Math.log(u(0)))*Math.cos(2*Math.PI*u(4));
}
function caseFactory(source=manifest){
 const report=require("./cohort_calibration").setup().report;
 const profiles=Object.fromEntries(["earlier","later"].map(k=>[k,require("./allocation_staffing").profileReport(report,k)]));
 function fresh(block,batch,i){
   const m=source[(block-1)*40+(batch-1)*8+i];
   if(m.block!==block||m.batch!==batch||m.i!==i)throw Error("Identity mismatch");
   return {seed:m.seed,noiseSeed:(m.noise-Math.imul(i+16,0x27d4eb2d))>>>0};
 }
 return cohort=>makeCases(profiles,[3*cohort-2,3*cohort-1,3*cohort],[0],[1,2],fresh,true);
}
function run(count=12){
 const generate=caseFactory(),rows=[];
 for(let cohort=1;cohort<=count;cohort++){
   const cases=generate(cohort);
   for(const factor of [1,2])for(let j=0;j<3;j++){
     const fixed=cases.map(c=>c.fits.find(f=>f.factor===factor));
     const models=fixed.map((f,i)=>components(f,cases[i].weeks[3],j));
     models.forEach(([base],i)=>{
       const f=fixed[i].metrics[j];
       if(Math.abs(base.mean-f.mean)>1e-8||Math.abs(1.2815515655446004*Math.sqrt(base.variance)-(f.high-f.low)/2)>1e-8)
         throw Error("Reference component diverged from scanner model");
     });
     const equal=models.map(m=>mix(m,worlds.map(()=>0)));
     for(const [world,p,scale] of worlds){
       const outcomes=cases.map(c=>target(c,p,scale)[j]);
       const scenarios=cases.map((c,i)=>({models:models[i],noise:fixed[i].noise,
         release:i+7*(c.weeks[3]-c.weeks[2])+2,
         read:()=>outcomes[i]+fixed[i].noise*observationError(c.seed,j)}));
       const adaptive=sequential(scenarios);
       const summarize=list=>{
         const total={interval:0,width:0,covered:0,absolute:0};
         list.forEach((f,i)=>{
           const scores=scoreReading(f,outcomes[i]);
           for(const key of Object.keys(total))total[key]+=scores[key];
         });
         return total;
       };
       rows.push({cohort,world,factor,metric:fixed[0].metrics[j].metric,n:cases.length,
         original:summarize(fixed.map(f=>f.metrics[j])),equal:summarize(equal),adaptive:summarize(adaptive),
         checkpoints:[0,29,59,89,119].map(i=>({day:i,used:adaptive[i].used,weights:adaptive[i].weights}))});
     }
   }
 }
 return rows;
}
module.exports={normal,components,mix,sequential,run,caseFactory,observationError};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_growth_mixture.json"),JSON.stringify(run()));
