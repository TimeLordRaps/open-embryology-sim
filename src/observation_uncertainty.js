"use strict";
const {study,forecastInputs,sequential}=require("./observation_replay");
const {replicateGaps,estimateGaps}=require("./observation_repeats");
const {individualGrowth,growthInterval}=require("./individual_growth");

function propagate(rows,fit,draws=500){
 if(!Number.isInteger(draws)||draws<1||draws>10000)throw RangeError("Invalid draws");
 let seed=12345;
 const sample=()=>{
   seed=Math.imul(1664525,seed)+1013904223>>>0;
   return rows[Math.floor(seed/4294967296*rows.length)];
 };
 const audit={draws,unsupported:0,below:0,above:0};
 function estimate(data,count){
   const {fraction,deviations}=estimateGaps(data);
   if(fraction===null||deviations.some(x=>x===null))return null;
   const noise=Math.hypot(...deviations)/Math.sqrt(2);
   if(noise<.5||noise>10)return null;
   if(count&&fraction<0)audit.below++;
   if(count&&fraction>.95)audit.above++;
   return fit({noise,biasShare:Math.max(0,Math.min(.95,fraction))});
 }
 const fixed=estimate(rows,false);
 if(!fixed)return {fixed:null,mixture:null,reason:"Reliability unavailable"};
 const values=[];
 for(let i=0;i<draws;i++){
   const v=estimate(rows.map(sample),true);
   if(v)values.push(v);
   else audit.unsupported++;
 }
 if(audit.unsupported)return {fixed,mixture:null,audit,reason:"Unsupported resamples"};
 const means=values.map(x=>x.mean);
 const deviations=values.map(x=>(x.high-x.low)/(2*1.2815515655446004));
 const mean=means.reduce((a,b)=>a+b,0)/draws;
 return {fixed,mixture:{mean,...growthInterval(means,deviations,means.map(()=>1/draws))},audit};
}
function run(cases,gaps,index,mode,day,metric,lag=0,secondLag=0){
 if(!cases[index]||!Number.isInteger(index)||![0,1,2].includes(metric)||cases.length!==gaps.length)throw RangeError("Invalid study");
 const released=cases.map(c=>sequential(c,mode,day,lag,secondLag));
 const rows=[];
 released.forEach(({ready,later},j)=>{
   if(j!==index&&ready&&later)rows.push(gaps[j]);
 });
 const {ready,later}=released[index];
 const {settings,obs}=forecastInputs(cases[index],ready,null,later,null,{noise:3,biasShare:0});
 const readings=obs.filter(x=>x.metric===metric);
 const fit=data=>quality=>individualGrowth({...settings,...quality},[24,30,36],data,false).updated.at(-1).sizes[metric];
 return {index,mode,day,metric,pairs:rows.length,readings,withoutSecond:later?propagate(rows,fit(readings.filter(x=>x.week!==30))):null,...propagate(rows,fit(readings))};
}
module.exports={run,propagate};
if(require.main===module){
 const cases=study();
 const gaps=replicateGaps(cases,0,3,.5);
 console.log(JSON.stringify(["same","rotate","once"].map(mode=>run(cases,gaps,16,mode,120,0)),null,2));
}
