"use strict";
const {caseFactory,components,mix,sequential,observationError}=require("./allocation_growth_mixture");
const {caseOrder}=require("./allocation_learning_queue");
const {worlds,target}=require("./allocation_growth_stress");
const {scoreReading}=require("./allocation_recovery_scores");

function assignments(cohort,pattern){
 const order=caseOrder(8000+cohort,"all");
 const dominant=(rank,k)=>rank<36?k:[0,1,2,3,4].filter(i=>i!==k)[Math.floor((rank-36)/6)];
 if(pattern==="even")return order.map(rank=>rank%5);
 if(pattern==="majority")return order.map(rank=>dominant(rank%60,0));
 if(pattern!=="change")throw RangeError("Invalid population");
 // Change composition halfway through while preserving all five rules.
 const ranks=[0,0],labels=[];
 for(const i of order){
   const phase=Number(i>=60);
   labels[i]=dominant(ranks[phase]++,phase?1:0);
 }
 return labels;
}
// Retrospective access stress. Match the number of affected reports
// within 15-day windows aligned to displayed checkpoints.
function schedules(reports,labels,cohort,repeat=0){
 const wide=worlds.findIndex(w=>w[0]==="wide");
 const affected=labels.map(k=>k===wide);
 const remaining=new Map();
 reports.forEach(({release},i)=>{
   release=Math.floor(release/15);
   if(affected[i])remaining.set(release,(remaining.get(release)||0)+1);
 });
 const matched=Array(reports.length).fill(false);
 for(const i of caseOrder(16000+cohort+repeat*100,"all")){
   const day=Math.floor(reports[i].release/15);
   if(remaining.get(day)>0){
     matched[i]=true;
     remaining.set(day,remaining.get(day)-1);
   }
 }
 const alter=(mask,delay)=>reports.map((r,i)=>mask[i]?
   {...r,release:delay?r.release+delay:null}:r);
 return {standard:reports,late:alter(affected,21),missing:alter(affected,0),
   matchedLate:alter(matched,21),matchedMissing:alter(matched,0)};
}
function runMixed(count=12,compare=false,visit=null,source){
 const generate=caseFactory(source),rows=[];
 for(let cohort=1;cohort<=count;cohort++){
   const cases=generate(cohort);
   for(const pattern of ["even","majority","change"]){
     const labels=assignments(cohort,pattern);
     const truth=cases.map((c,i)=>target(c,...worlds[labels[i]].slice(1)));
     for(const factor of [1,2])for(let j=0;j<3;j++){
       const fixed=cases.map(c=>c.fits.find(f=>f.factor===factor));
       const reports=cases.map((c,i)=>({
         models:components(fixed[i],c.weeks[3],j),noise:fixed[i].noise,
         release:i+7*(c.weeks[3]-c.weeks[2])+2,
         read:()=>truth[i][j]+fixed[i].noise*observationError(c.seed,j)
       }));
       if(visit){
         visit({cohort,pattern,factor,j,reports,labels,truth,readings:fixed.map(({pair,noise})=>({pair,noise}))});
         continue;
       }
       for(const [access,scheduled] of Object.entries(compare?schedules(reports,labels,cohort):{standard:reports})){
       const forecasts={
         fixed:fixed.map(f=>f.metrics[j]),
         equal:reports.map(r=>mix(r.models,[0,0,0,0,0])),
         shared:sequential(scheduled),population:sequential(scheduled,"population")
       };
       const groups=[];
       for(const phase of [0,1])for(const [k,[rule]] of worlds.entries()){
         const ids=labels.flatMap((label,i)=>label===k&&Number(i>=60)===phase?[i]:[]);
         if(!ids.length)continue;
         const scores={};
         for(const [key,list] of Object.entries(forecasts)){
           const sum={covered:0,interval:0,width:0,absolute:0};
           for(const i of ids){
             const s=scoreReading(list[i],truth[i][j]);
             for(const field of Object.keys(sum))sum[field]+=s[field];
           }
           scores[key]=sum;
         }
         groups.push({phase,rule,n:ids.length,scores});
       }
       rows.push({...(compare?{access}:{}),cohort,pattern,factor,metric:fixed[0].metrics[j].metric,groups,
         checkpoints:[0,29,59,89,119].map(i=>({day:i,used:forecasts.shared[i].used,
           shared:forecasts.shared[i].weights,population:forecasts.population[i].weights}))});
       }
     }
   }
 }
 return rows;
}
module.exports={runMixed,assignments,schedules};
if(require.main===module){
 const rows=runMixed(12,true);
 const save=(file,data)=>require("node:fs").writeFileSync(require("node:path").join(__dirname,file),JSON.stringify(data));
 save("allocation_mixed_access.json",rows);
 save("allocation_mixed_growth.json",rows.filter(r=>r.access==="standard").map(({access,...rest})=>rest));
}
