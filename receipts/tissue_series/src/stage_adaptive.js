"use strict";
// Refine both endpoints of every coarse source/non-source interface.
// Never select pieces using concentrations from the fine solve.
function contactNetwork(fine,coarse,sourceCode,dims,extent,areaOf,axial=true){
 const {parents,nodes,links}=fine;
 if(!parents||parents.length!==nodes.length||!coarse.nodes.some(n=>n.code===sourceCode))
   throw Error("Invalid contact refinement");
 const refine=new Set();
 for(const [a,b] of coarse.links){
   if((coarse.nodes[a].code===sourceCode)!==(coarse.nodes[b].code===sourceCode)){
     refine.add(a);refine.add(b);
   }
 }
 const cells=dims.reduce((a,b)=>a*b,1),scale=Math.cbrt(extent.reduce((a,b)=>a*b,1));
 const merged=[],ids=new Map(),remaining=coarse.nodes.map(n=>n.count);
 const projection=nodes.map((node,i)=>{
   const j=parents[i],p=coarse.nodes[j];
   if(!p||p.code!==node.code)throw Error("Invalid parent");
   remaining[j]-=node.count;
   if(refine.has(j))return merged.push(node)-1;
   if(!ids.has(j))ids.set(j,merged.push(p)-1);
   return ids.get(j);
 });
 if(remaining.some(x=>x!==0))throw Error("Invalid parent volume");
 const faces=new Map();
 for(const [a,b,f] of links){
   const i=Math.min(projection[a],projection[b]),j=Math.max(projection[a],projection[b]);
   if(i===j)continue;
   const key=i+","+j;
   if(!faces.has(key))faces.set(key,[i,j,[0,0,0]]);
   const sum=faces.get(key)[2];
   f.forEach((x,k)=>sum[k]+=x);
 }
 const edges=Array.from(faces.values(),([i,j,f])=>{
   const a=merged[i],b=merged[j];
   let area=areaOf(f,dims,extent)/scale**2;
   if(axial&&a.code===b.code){
     // Mixed-size neighbours may differ in more than one block index.
     const k=f.findIndex(x=>x>0);
     if(k<0||f.filter(Boolean).length!==1)throw Error("Ambiguous normal");
     const delta=Math.abs(a.sum[k]/a.count-b.sum[k]/b.count);
     if(!(delta>=1))throw Error("Invalid normal separation");
     area/=delta*extent[k]/dims[k]/scale;
   }
   return [i,j,area];
 });
 const codes=merged.map(n=>n.code);
 return {volumes:merged.map(n=>n.count/cells),codes,edges,projection,
   source:codes.flatMap((code,i)=>code===sourceCode?[i]:[]),refined:refine.size};
}
if(typeof module!=="undefined")module.exports={contactNetwork};
