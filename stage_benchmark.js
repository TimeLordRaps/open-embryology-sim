"use strict";
// A direction must remain uniquely nearest in every refit and every frame.
function registrationSummary(frames){
 if(frames.length!==3||!frames[0].length)throw Error("Missing frames");
 const n=frames[0].length;
 const counts=frames.map(frame=>{
   if(frame.length!==n)throw Error("Incomplete frame");
   let full=0,stable=0;
   const flags=frame.map((r,k)=>{
     if(r.id!==frames[0][k].id||!r.refits.length||r.refits.length!==frames[0][k].refits.length)
       throw Error("Unpaired comparison");
     const ok=r.baseline.first&&r.refits.every(t=>t.first);
     full+=Number(r.baseline.first);stable+=Number(ok);
     return ok;
   });
   return {full,stable,flags};
 });
 return {n,full:counts.map(c=>c.full),stable:counts.map(c=>c.stable),
   robust:counts[0].flags.filter((_,k)=>counts.every(c=>c.flags[k])).length};
}
function jointMembership(left,right){
 const index=frames=>{
   const byId=new Map();
   frames.forEach((rows,ref)=>{
     const seen=new Set();
     for(const row of rows){
       if(seen.has(row.id))throw Error("Duplicate direction");
       seen.add(row.id);
       if(!byId.has(row.id))byId.set(row.id,new Map());
       const tests=byId.get(row.id);
       for(const t of [row.baseline,...row.refits]){
         const key=JSON.stringify([ref,t.omit]);
         if(tests.has(key)||typeof t.first!=="boolean")throw Error("Invalid result");
         tests.set(key,t.first);
       }
     }
   });
   if(frames.length!==3||frames.some(f=>f.length!==byId.size)||!byId.size)throw Error("Incomplete directions");
   return byId;
 };
 const a=index(left),b=index(right);
 if(a.size!==b.size)throw Error("Different pools");
 return [...a].map(([id,x])=>{
   const y=b.get(id);
   if(!y||x.size!==y.size||[...x.keys()].some(k=>!y.has(k)))throw Error("Different tests");
   const stable=m=>[...m.values()].every(Boolean);
   const diff=[...x.keys()].find(k=>x.get(k)!==y.get(k));
   const [ref,omit]=diff?JSON.parse(diff):[0,""];
   return {id,left:stable(x),right:stable(y),changed:!!diff,ref,omit,
     leftFirst:x.get(diff),rightFirst:y.get(diff)};
 });
}
function registrationStudy(scaled,target,match,pairs,extras,extents,method,records){
 const frames=scaled.map((_,ref)=>{
   const rows=viewerComparison(scaled,target,ref,method,match);
   return pairs.flatMap(([,group],index)=>
     stageRanks(group,extras,rows,extents,transformStage).map(r=>({...r,id:[index,r.i,r.j].join("/")})));
 });
 const summary=registrationSummary(frames);
 if(records)records.set(method,frames);
 return summary;
}
if(typeof module!=="undefined")module.exports={registrationSummary,jointMembership};
