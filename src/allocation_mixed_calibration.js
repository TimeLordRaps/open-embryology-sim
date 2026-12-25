"use strict";
const {runMixed,schedules}=require("./allocation_mixed_growth");
const {sequential}=require("./allocation_growth_mixture");
const {worlds}=require("./allocation_growth_stress");
const {scoreReading}=require("./allocation_recovery_scores");
const {freshManifest}=require("./allocation_access_holdout");

function ratio({mean,low,high},y){
 if(!(low<mean&&mean<high)||![low,mean,high,y].every(Number.isFinite))throw RangeError("Invalid interval");
 return Math.abs(y-mean)/(y<mean?mean-low:high-mean);
}
function scale({mean,low,high},k){
 if(!Number.isFinite(k)||k<=0)throw RangeError("Invalid scale");
 return {mean,low:mean-k*(mean-low),high:mean+k*(high-mean)};
}
function threshold(values){
 const rank=Math.ceil(4*(values.length+1)/5);
 if(rank>values.length||!values.every(x=>Number.isFinite(x)&&x>=0))throw RangeError("Invalid calibration sample");
 return [...values].sort((a,b)=>a-b)[rank-1];
}
function train(){
 const fits={};
 runMixed(12,false,({pattern,factor,j,reports,labels,truth})=>{
   if(pattern!=="even")return;
   const groups=fits[[factor,j]]??=worlds.map(()=>[]);
   sequential(reports,"population").forEach((m,i)=>groups[labels[i]].push(ratio(m,truth[i][j])));
 });
 for(const [key,groups] of Object.entries(fits)){
   if(groups.some(a=>a.length!==288))throw Error("Incomplete training data");
   fits[key]={base:1,pooled:threshold(groups.flat()),guard:Math.max(...groups.map(threshold))};
 }
 return fits;
}
function evaluate(fits,count=12){
 const rows=[];
 runMixed(count,false,({cohort,pattern,factor,j,reports,labels,truth})=>{
   for(const [access,list] of Object.entries(schedules(reports,labels,cohort))){
     const forecasts=sequential(list,"population");
     const groups=new Map();
     forecasts.forEach((m,i)=>{
       const rule=worlds[labels[i]][0],phase=+(i>=60),key=rule+phase;
       if(!groups.has(key))groups.set(key,{rule,phase,n:0});
       const g=groups.get(key);
       g.n++;
       for(const [method,k] of Object.entries(fits[[factor,j]])){
         const s=scoreReading(method==="base"?m:scale(m,k),truth[i][j]);
         const total=g[method]??={covered:0,width:0,interval:0};
         for(const f of Object.keys(total))total[f]+=s[f];
       }
     });
     rows.push({cohort,pattern,factor,j,access,groups:[...groups.values()]});
   }
 },freshManifest());
 return rows;
}
module.exports={ratio,scale,threshold,train,evaluate};
if(require.main===module){
 const fits=train();
 console.log(fits);
 const rows=evaluate(fits);
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_mixed_calibration.json"),JSON.stringify({fits,rows}));
}
