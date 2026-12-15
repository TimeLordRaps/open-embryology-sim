"use strict";
const {jointBatch,jointCohortData}=require("./joint_cohort");
const {scannerStudy}=require("./scanner_cohort");
const {jointUpdate}=require("./joint_update");
const {scoreReading}=require("./allocation_recovery_scores");

function scaleFor(rows){
 const ratios=rows.map(({forecast:f,y})=>{
   scoreReading(f,y);
   if(!(f.high>f.mean&&f.mean>f.low))throw RangeError("Zero interval radius");
   return Math.abs(y-f.mean)/(y<f.mean?f.mean-f.low:f.high-f.mean);
 }).sort((a,b)=>a-b);
 const rank=Math.ceil(0.8*(rows.length+1));
 if(rank>rows.length)throw RangeError("Insufficient calibration cases");
 return ratios[rank-1];
}

function makeCases(profiles,blocks,shifts,noiseLevels=[1],fresh=null,retainHistory=false){
 const cases=[],sensitivity=new Map();
 for(const block of blocks)for(let batch=1;batch<=5;batch++){
   const entries=profiles[batch%2?"earlier":"later"].schedules[0].results;
   for(const [i,{study}] of entries.entries()){
     const {weeks,inputs}=study;
     const seeds=fresh?fresh(block,batch,i):jointBatch(inputs.seed,batch,block);
     const noiseSeed=(seeds.noiseSeed+Math.imul(i+16,0x27d4eb2d))>>>0;
     const {model,reading}=jointCohortData({...inputs,...seeds,scannerModel:undefined,
       now:inputs.anchor.week,actualNoise:inputs.noise,actualPersistence:inputs.persistence,noiseSeed});
     let scan;
     if(fresh){
       const {sharedError,commonShare,scanners}=inputs.scannerModel;
       const rho=sharedError*(scanners[0]===scanners[1]?1:commonShare);
       const path=model.paths[0],a=path[0].map(()=>reading(0)),b=path[1].map(()=>reading(0));
       const visible=[path[0].map((x,j)=>x+a[j]),path[1].map((x,j)=>x+rho*a[j]+Math.sqrt(1-rho*rho)*b[j])];
       scan={outcome:path[2],revisions:[{visible}]};
     }else scan=scannerStudy({...inputs,block,batch,reportWeeks:undefined}).example;
     if(inputs.noiseStream!==i||scan.outcome.some((v,j)=>v!==model.paths[0][2][j]))throw Error("Case mismatch");
     const [first,second]=scan.revisions.at(-1).visible;
     const follow=scan.outcome.map(reading);
     // A second synthetic reading is used only for subsequent cases.
     const repeat=noiseLevels.length>1?scan.outcome.map(reading):null;
     const fits=noiseLevels.flatMap(factor=>shifts.map(shift=>{
       const sizes=follow.map((x,m)=>x+(factor-1)*(x-scan.outcome[m]));
       const scans=[inputs.anchor,{week:weeks[0],sizes:first},{week:weeks[1],sizes:second.map(x=>x+shift)},
         {week:weeks[2],sizes}];
       const scannerModel={...inputs.scannerModel,scanners:[...inputs.scannerModel.scanners,2]};
       const result=jointUpdate({...inputs,scannerModel,scans,now:weeks[2],partial:true}).scannerForecast;
       if(result.status!=="AVAILABLE"||result.future[0].week!==model.linked[3].week)throw Error("Wrong target");
       const metrics=result.future[0].updated;
       if(!repeat)return {shift,factor,metrics};
       const key=[batch%2,i].join("/");
       if(!sensitivity.has(key)){
         // The forecast is affine for a fixed calendar and covariance.
         // Perturb each third-visit measurement by one millimetre.
         const gain=metrics.map(()=>0);
         for(let m=0;m<3;m++){
           const changed=scans.slice();
           changed[3]={week:weeks[2],sizes:sizes.map((x,l)=>x+Number(l===m))};
           const refit=jointUpdate({...inputs,scannerModel,scans:changed,now:weeks[2],partial:true});
           refit.scannerForecast.future[0].updated.forEach((f,j)=>gain[j]+=(f.mean-metrics[j].mean)**2);
         }
         sensitivity.set(key,gain);
       }
       const secondReading=repeat.map((x,m)=>x+(factor-1)*(x-scan.outcome[m]));
       return {shift,factor,metrics,...(retainHistory?{posterior:result.posterior}:{}),gain:sensitivity.get(key),noise:inputs.noise,pair:[sizes,secondReading]};
     }));
     cases.push({block,batch,i,seed:seeds.seed,noiseSeed,firstNoise:fresh?noiseSeed:(seeds.noiseSeed+Math.imul(i,0x27d4eb2d))>>>0,
       fits,...(retainHistory?{history:model.paths[0].slice(0,3),weeks:model.linked.slice(0,4).map(v=>v.week),persistence:inputs.persistence}:{}),outcome:model.paths[0][3]});
   }
 }
 return cases;
}

// Unitless ratio of observed to nominal reading variance. The current
// case never contributes to its own estimate.
function priorVariance(history){
 if(!history.length)return 1;
 let total=0;
 for(const {pair,noise} of history){
   if(!Number.isFinite(noise)||noise<=0||!Array.isArray(pair)||pair.length!==2||
      ![...pair].every(a=>Array.isArray(a)&&a.length===3&&[...a].every(Number.isFinite)))
     throw RangeError("Invalid paired readings");
   for(let j=0;j<3;j++)total+=((pair[0][j]-pair[1][j])/noise)**2;
 }
 const ratio=total/(6*history.length);
 if(!Number.isFinite(ratio))throw RangeError("Nonfinite variance");
 return ratio;
}
function propagate(f,gain,noise,ratio){
 const extra=Math.max(0,ratio-1)*noise**2*gain;
 if(!Number.isFinite(extra)||gain<0||noise<=0||ratio<0)throw RangeError("Invalid variance");
 if(!extra)return f;
 const radius=Math.hypot((f.high-f.low)/2,1.2815515655446004*Math.sqrt(extra));
 return {...f,low:f.mean-radius,high:f.mean+radius};
}
function replayNoise(cases,shift,factor,every){
 const history=[],rows=[];
 for(const c of cases){
   const fit=c.fits.find(v=>v.shift===shift&&v.factor===factor);
   const ratio=priorVariance(history);
   const revised=fit.metrics.map((f,j)=>propagate(f,fit.gain[j],fit.noise,ratio));
   rows.push({ratio,prior:history.length,revised});
   if(every&&rows.length%every===0)history.push({pair:fit.pair,noise:fit.noise});
 }
 return rows;
}
function calibrate(){
 const report=require("./cohort_calibration").setup().report;
 const profiles=Object.fromEntries(["earlier","later"].map(k=>[k,require("./allocation_staffing").profileReport(report,k)]));
 const training=makeCases(profiles,[89,90,91,92],[0]);
 const scales=training[0].fits[0].metrics.map((f,j)=>Object.freeze({metric:f.metric,
   scale:scaleFor(training.map(c=>({forecast:c.fits[0].metrics[j],y:c.outcome[j]})))}));
 // All three alternatives are fixed using only the original training blocks.
 const pooled=scaleFor(training.flatMap(c=>c.fits[0].metrics.map((forecast,j)=>({forecast,y:c.outcome[j]}))));
 const methods={individual:scales.map(s=>s.scale),half:scales.map(s=>(1+s.scale)/2),pooled:scales.map(()=>pooled)};
 const shifts=[0,-5,5],test=makeCases(profiles,[93,94,95,96],shifts);
 const holdout=makeCases(profiles,[97,98,99],shifts,[1,2]);
 const seeds=new Set(),noise=new Set();
 for(const c of [...training,...test,...holdout]){
   if(seeds.has(c.seed)||noise.has(c.noiseSeed)||noise.has(c.firstNoise)||c.noiseSeed===c.firstNoise)
     throw Error("Seed collision");
   seeds.add(c.seed);noise.add(c.noiseSeed);noise.add(c.firstNoise);
 }
 function summarize(cases,method,factor){
   return shifts.flatMap(shift=>scales.map(({metric},j)=>{
     const scale=methods[method][j];
     const original={covered:0,width:0,interval:0},adjusted={...original};
     for(const c of cases){
       const f=c.fits.find(v=>v.factor===factor&&v.shift===shift).metrics[j];
       if(f.metric!==metric)throw Error("Fit mismatch");
       const revised={mean:f.mean,low:f.mean+scale*(f.low-f.mean),high:f.mean+scale*(f.high-f.mean)};
       for(const [sum,fit] of [[original,f],[adjusted,revised]]){
         const s=scoreReading(fit,c.outcome[j]);
         for(const key of Object.keys(sum))sum[key]+=s[key];
       }
     }
     return {shift,metric,scale,n:cases.length,original,adjusted};
   }));
 }
 const rows=summarize(test,"individual",1);
 const stress=[1,2].flatMap(factor=>Object.keys(methods).flatMap(method=>
   summarize(holdout,method,factor).map(row=>({...row,method,factor}))));
 const adaptive=[];
 for(const factor of [1,2])for(const shift of shifts)for(const every of [0,8,4,1]){
   const replay=replayNoise(holdout,shift,factor,every);
   let covered=0,width=0,interval=0,n=0;
   replay.forEach(({revised},i)=>revised.forEach((f,j)=>{
     const s=scoreReading(f,holdout[i].outcome[j]);
     n++;covered+=s.covered;width+=s.width;interval+=s.interval;
   }));
   adaptive.push({factor,shift,every,n,covered,width,interval,prior:replay.at(-1).prior,ratio:replay.at(-1).ratio});
 }
 return {training,test,rows,holdout,stress,adaptive};
}
module.exports={makeCases,scaleFor,calibrate,priorVariance,propagate,replayNoise};
if(require.main===module){
 const {rows,stress,adaptive,holdout}=calibrate();
 const learning=holdout.map(c=>c.fits.map(f=>({...f,template:c.i,errors:f.metrics.map((m,j)=>Math.abs(m.mean-c.outcome[j]))})));
 process.stdout.write(JSON.stringify({rows,stress,adaptive,learning}));
}
