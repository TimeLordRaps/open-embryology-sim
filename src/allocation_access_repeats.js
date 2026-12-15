"use strict";
const {runMixed,schedules}=require("./allocation_mixed_growth");
const {normal,sequential,mix}=require("./allocation_growth_mixture");
const {worlds}=require("./allocation_growth_stress");
function repeatAccess(count=12,repeats=100,source){
 const rows=[];
 runMixed(count,false,({cohort,pattern,factor,j,reports,labels,truth})=>{
   const ids=labels.flatMap((k,i)=>worlds[k][0]==="wide"?[i]:[]);
   const probabilities=ids.map(i=>reports[i].models.map(m=>normal((truth[i][j]-m.mean)/Math.sqrt(m.variance))));
   function covered(schedule){
     const predictions=sequential(schedule,"population",true);
     return ids.map((i,index)=>{
       const w=predictions[i].weights;
       const p=probabilities[index].reduce((s,x,k)=>s+w[k]*x,0);
       if(!Number.isFinite(p))throw Error("Invalid probability");
       // Near a cutoff use the same finite-precision bounds as the full report.
       if(Math.min(Math.abs(p-.1),Math.abs(p-.9))<1e-7){
         const m=mix(reports[i].models,w.map(Math.log));
         return +(truth[i][j]>=m.low&&truth[i][j]<=m.high);
       }
       return +(p>=.1&&p<=.9);
     });
   }
   const row={cohort,pattern,factor,j,phases:ids.map(i=>+(i>=60)),late:[],missing:[]};
   if(source){
     const set=schedules(reports,labels,cohort);
     row.selective={};
     for(const key of ["late","missing","standard"]){
       const hits=covered(set[key]);
       row.selective[key]=[0,1].map(phase=>hits.reduce((s,x,i)=>s+(row.phases[i]===phase?x:0),0));
     }
     row.n=[0,1].map(p=>row.phases.filter(x=>x===p).length);
   }
   for(let r=0;r<repeats;r++){
     const set=schedules(reports,labels,cohort,r);
     for(const [key,name] of [["late","matchedLate"],["missing","matchedMissing"]]){
       const hits=covered(set[name]);
       row[key].push([0,1].map(phase=>hits.reduce((s,x,i)=>s+(row.phases[i]===phase?x:0),0)));
     }
   }
   delete row.phases;
   rows.push(row);
 },source);
 return rows;
}
module.exports={repeatAccess};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_access_repeats.json"),JSON.stringify(repeatAccess()));
