"use strict";
// Each direction uses all additional named candidates in the destination.
// Match omissions by name: the viewer sorts refits by displacement per stage.
function stageRanks(group,extras,rows,extents,apply,selected=""){
 const results=[];
 function point(i,item,omit){
   const r=rows[i];
   const fit=!omit||!r.variants.length?r.fit:r.variants.find(v=>v.omit===omit)?.fit;
   if(!fit)throw Error("Missing paired refit");
   const p=apply(fit,item.centre.map((x,k)=>x*extents[i][k]));
   if(p.length!==3||!p.every(Number.isFinite))throw Error("Invalid transformed centre");
   return p;
 }
 for(const [i,src] of group)for(const [j,dst] of group){
   if(i===j)continue;
   const pool=Object.entries(extras[j]).filter(([,v])=>v.candidate);
   if(pool.length<2||!extras[i][src].candidate||extras[i][src].candidate!==extras[j][dst].candidate)
     throw Error("Invalid candidate pool");
   const trials=["",...rows[i].keys].map(omit=>{
     const p=point(i,extras[i][src],omit);
     const distances=pool.map(([code,item])=>{
       const q=point(j,item,omit);
       return {code,name:item.candidate,d:Math.hypot(...q.map((x,k)=>x-p[k]))};
     });
     const target=distances.find(v=>v.code===dst);
     const others=distances.filter(v=>v!==target).sort((a,b)=>a.d-b.d);
     const tolerance=1e-12*Math.max(1,target.d);
     const closer=others.filter(v=>v.d<target.d-tolerance).length;
     const tied=others.filter(v=>Math.abs(v.d-target.d)<=tolerance).length;
     return {omit,rank:1+closer,tied,nearest:others[0].name,first:!closer&&!tied};
   });
   const current=trials.find(t=>t.omit===selected);
   if(!current)throw Error("Unexpected omission");
   results.push({i,j,n:pool.length,current,baseline:trials[0],refits:trials.slice(1)});
 }
 return results;
}
if(typeof module!=="undefined")module.exports={stageRanks};
