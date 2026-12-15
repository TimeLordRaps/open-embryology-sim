"use strict";
function chooseShared(training,counts,budget,balanced){
 const policies=["alternate","middle","vote"];
 const totals={},rates={};
 for(const labels of counts)for(const [name,n] of Object.entries(labels))
   totals[name]=(totals[name]||0)+n;
 for(const name of Object.keys(totals)){
   const samples=[];
   for(const slabs of training){
     let n=0;
     const hits=policies.map(()=>0);
     for(const s of slabs){
       if(!s.labels[name])continue;
       n+=s.labels[name];
       policies.forEach((p,i)=>{
         hits[i]+=s.plans[p].bins[name].slice(0,budget).reduce((a,b)=>a+b,0);
       });
     }
     if(n)samples.push(hits.map(x=>x/n));
   }
   rates[name]=policies.map((_,i)=>samples.length?samples.reduce((v,r)=>v+r[i],0)/samples.length:0);
 }
 return counts.map(labels=>{
   const scores=policies.map((_,i)=>Object.entries(labels).reduce((score,[name,n])=>
     score+rates[name][i]*n/(balanced?totals[name]:1),0));
   return policies[scores.indexOf(Math.max(...scores))];
 });
}
if(typeof module!=="undefined")module.exports={chooseShared};

// Retrospective only. This function sees outcomes and must stay outside chooseShared.
function sharedCeiling(groups,budget){
 const policies=["alternate","middle","vote"];
 const totals=Object.create(null);
 for(const g of groups)for(const [name,n] of Object.entries(g.labels))
   totals[name]=(totals[name]||0)+n;
 const labels=Object.keys(totals).length;
 const result={windows:0,mean:0,single:0};
 const fixed=policies.map(()=>0);
 for(const group of groups){
   const scores=policies.map((p,i)=>{
     let n=0,mean=0;
     for(const [name,row] of Object.entries(group.plans[p].bins)){
       const hits=row.slice(0,budget).reduce((a,b)=>a+b,0);
       n+=hits;
       mean+=hits/totals[name]/labels;
     }
     fixed[i]+=n;
     return {n,mean};
   });
   result.windows+=Math.max(...scores.map(r=>r.n));
   result.mean+=Math.max(...scores.map(r=>r.mean));
 }
 result.single=Math.max(...fixed);
 return result;
}
if(typeof module!=="undefined")module.exports.sharedCeiling=sharedCeiling;
