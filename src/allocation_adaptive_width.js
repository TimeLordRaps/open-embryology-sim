"use strict";
const {createHash}=require("node:crypto");
const {manifest}=require("../fixtures/allocation_cohort_replay.json");
const {source:second}=require("../fixtures/allocation_access_holdout.json");
const {runMixed,schedules}=require("./allocation_mixed_growth");
const {sequential}=require("./allocation_growth_mixture");
const {scale}=require("./allocation_mixed_calibration");
const {scoreReading}=require("./allocation_recovery_scores");
const {worlds}=require("./allocation_growth_stress");

function thirdManifest(prefix="adaptive-v1",exclude=[]){
 const seen=new Set([0,...manifest.concat(second,exclude).flatMap(m=>[m.seed,m.noise])]);
 function next(key){
   for(let i=0;;i++){
     const v=createHash("sha256").update(prefix+"/"+key+"/"+i).digest().readUInt32LE();
     if(!seen.has(v)){seen.add(v);return v;}
   }
 }
 return manifest.map(({block,batch,i},k)=>({block,batch,i,seed:next(k+"/path"),noise:next(k+"/noise")}));
}
// Prior strength 30 reports at unit variance ratio. Only widen, at most 50%.
function spread(history,count){
 if(!Number.isInteger(count)||count<0||count>history.length)throw RangeError("Invalid matched count");
 return Array.from({length:count},(_,i)=>history[Math.floor((i+.5)*history.length/count)]);
}
function adaptive(list,windows=false){
 const evidence=[];
 const forecasts=sequential(list,"population");
 const due=new Map();
 let total=30,n=0,budget=0;
 return forecasts.map((m,day)=>{
   for(const i of due.get(day)||[]){
     const r=list[i],f=forecasts[i];
     const variance=r.models.reduce((s,c,k)=>s+f.weights[k]*(c.variance+(c.mean-f.mean)**2),0);
     const residual=r.read()-f.mean;
     const contribution=(residual**2-r.noise**2)/variance;
     if(!Number.isFinite(contribution)||variance<=0)throw RangeError("Invalid variance update");
     if(windows)evidence.push({origin:i,released:day,contribution,penalty:2*(1+r.noise**2/variance)**2});
     total+=contribution;
     // Reference variance of a squared normal residual including reading noise.
     budget+=2*(1+r.noise**2/variance)**2;
     n++;
   }
   if(n!==m.used)throw Error("Release count mismatch");
   const release=list[day].release;
   if(release!==null){
     if(!due.has(release))due.set(release,[]);
     due.get(release).push(day);
   }
   function widths(total,budget,n,prior=30){
     const k=Math.sqrt(Math.max(1,Math.min(2.25,total/(prior+n))));
     const guardedK=Math.sqrt(Math.max(1,Math.min(2.25,(total-1.5*Math.sqrt(budget))/(prior+n))));
     return {base:m,adaptive:scale(m,k),guarded:guardedK===1?m:scale(m,guardedK),guardedK,k,n};
   }
   const result=widths(total,budget,n);
   if(windows){
     for(const [key,age] of [["released",15],["origin",45],["week",7]]){
       const kept=evidence.filter(x=>day-x[key==="week"?"released":key]<age);
       result[key]=widths(kept.reduce((s,x)=>s+x.contribution,30),kept.reduce((s,x)=>s+x.penalty,0),kept.length);
     }
   }
   if(windows==="controls"){
     const count=result.week.n,matched=spread(evidence,count);
     const fraction=count&&n?30*count/n:30;
     const estimate=(items,prior)=>widths(items.reduce((s,x)=>s+x.contribution,prior),
       items.reduce((s,x)=>s+x.penalty,0),items.length,prior);
     result.spread=estimate(matched,30);
     result.spreadScaled=estimate(matched,fraction);
     result.weekScaled=estimate(evidence.filter(x=>day-x.released<7),fraction);
   }
   return result;
 });
}
function run(count=12,guard=false,source=thirdManifest(),combine=null){
 const methods=guard?["base","adaptive","guarded"]:["base","adaptive"];
 if(combine)methods.push('tenth','fifth');
 const rows=[];
 runMixed(count,false,({cohort,pattern,factor,j,reports,labels,truth,readings})=>{
   const choices=combine?{tenth:combine(readings,10),fifth:combine(readings,5)}:{};
   for(const [access,list] of Object.entries(schedules(reports,labels,cohort))){
     const predictions=adaptive(list);
     for(const phase of [0,1]){
       const out={cohort,pattern,factor,j,access,phase,k:0,wide:0};
       for(const method of methods)out[method]={covered:0,wide:0,width:0,interval:0};
       for(let i=phase*60;i<(phase+1)*60;i++){
         const p=predictions[i],wide=worlds[labels[i]][0]==="wide";
         out.k+=p.k;
         if(guard)out.widened=(out.widened??0)+Number(p.guardedK>1);
         out.wide+=+wide;
         for(const method of methods){
           const chosen=choices[method]?.[i];
           if(chosen)out[method].switches=(out[method].switches??0)+Number(chosen==='adaptive');
           const s=scoreReading(p[chosen??method],truth[i][j]);
           for(const key of ["covered","width","interval"])out[method][key]+=s[key];
           if(wide)out[method].wide+=s.covered;
         }
       }
       rows.push(out);
     }
   }
 },source);
 return {source,rows};
}
module.exports={spread,adaptive,run,thirdManifest};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_adaptive_width.json"),JSON.stringify(run()));
