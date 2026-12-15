"use strict";
// Extend the viewer without modifying the frozen stage_geometry.js study.
function viewerComparison(labels,target,reference,method,match=false){
 if(method!=="jointProper")return stageComparison(labels,target,reference,method,match);
 if(labels.length!==3||![0,1,2].includes(reference)||typeof match!=="boolean")throw Error("Invalid joint request");
 const pair=[0,1,2].filter(i=>i!==reference);
 const exclude=[["Heart_lumen","Myocardium"],["Neural_tube","Neural_canal"]].find(p=>p.includes(target))??[target];
 const keys=Object.keys(labels[reference]).filter(k=>!exclude.includes(k)).sort();
 function solve(keep){
   const radii=labels.map(g=>match?landmarkRadius(g,keep):1);
   const [a,b]=pair.map(i=>{
     const factor=radii[reference]/radii[i];
     const source=Object.fromEntries(keep.map(k=>[k,{centre:labels[i][k].centre.map(x=>x*factor)}]));
     return stageCandidates(source,labels[reference],keep).filter(preservesHandedness).map(f=>{
       const fit={...f,factor};
       return {fit,points:keep.flatMap(k=>transformStage(fit,labels[i][k].centre))};
     });
   });
   let best=Infinity,next=Infinity,choice;
   for(const x of a)for(const y of b){
     let score=x.fit.score+y.fit.score;
     for(let k=0;k<x.points.length;k++)score+=(x.points[k]-y.points[k])**2;
     if(score<best){next=best;best=score;choice=[x.fit,y.fit]}
     else next=Math.min(next,score);
   }
   if(!choice||next-best<1e-12)throw Error("Ambiguous joint rotation");
   const result=[];
   result[reference]={order:[0,1,2],sign:[1,1,1],shift:[0,0,0],factor:1};
   pair.forEach((i,j)=>result[i]=choice[j]);
   return result;
 }
 const base=solve(keys),refits=keys.map(k=>solve(keys.filter(v=>v!==k)));
 const distance=(p,q)=>Math.hypot(...p.map((x,j)=>x-q[j]));
 return labels.map((g,i)=>{
   const fit=base[i],c=transformStage(fit,g[target].centre);
   const variants=i===reference?[]:keys.map((omit,j)=>{
     const f=refits[j][i],point=transformStage(f,g[target].centre);
     const changed=f.order.some((v,k)=>v!==fit.order[k]||f.sign[k]!==fit.sign[k]);
     return {omit,fit:f,point,changed,move:distance(point,c)};
   }).sort((a,b)=>b.move-a.move);
   return {fit,c,variants,keys,error:distance(c,labels[reference][target].centre)};
 });
}
