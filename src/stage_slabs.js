"use strict";
// Partition the source section sequence into thirds. No interpolation.
function sectionNetwork(parts,grid,labels,extent,base,target,areaOf){
 const codes=[],keys=[],clouds=[],volumes=[],source=[],edges=[],index=new Map();
 const depth=grid.dims[2],cells=grid.dims.reduce((a,b)=>a*b,1);
 const length=Math.cbrt(extent.reduce((a,b)=>a*b,1));
 for(const [code,{name}] of Object.entries(grid.entries)){
   const original=labels[name],cloud=base.clouds[base.keys.indexOf(name)];
   let count=0;
   for(let s=0;s<3;s++){
     const id=256*s+Number(code),n=parts.counts[id];
     if(!n)continue;
     count+=n;
     if(name===target)source.push(keys.length);
     index.set(id,keys.length);
     codes.push(Number(code));keys.push(name+" / third "+(s+1));clouds.push([]);volumes.push(n/cells);
   }
   if(count!==original.count||cloud.length*3!==original.points.length)throw Error("Partition mismatch");
   cloud.forEach((p,j)=>{
     const z=Math.floor(original.points[3*j+2]*depth);
     clouds[index.get(256*Math.floor(3*z/depth)+Number(code))].push(p);
   });
 }
 for(const [key,faces] of Object.entries(parts.links)){
   const [i,j]=key.split("/").map(x=>index.get(Number(x)));
   edges.push([i,j,areaOf(faces,grid.dims,extent)/length**2]);
 }
 return {keys,clouds,volumes,edges,source,base,codes};
}
// Collapse only bands connected by same-code faces. Distinct components
// of one code can remain independent even under arbitrarily rapid mixing.
function bandExchange(net,time,external,internal,solve){
 const {codes,edges,volumes,source}=net;
 if(codes.length!==volumes.length||![internal,external].every(v=>Number.isFinite(v)&&v>=0))
   throw RangeError("Invalid mixing parameters");
 const roots=codes.map((_,i)=>i);
 const weighted=[];
 for(const [i,j,area] of edges){
   const same=codes[i]===codes[j];
   if(same){
     const old=roots[j],next=roots[i];
     for(let k=0;k<roots.length;k++)if(roots[k]===old)roots[k]=next;
   }
   const rate=same?internal:external;
   if(rate>0)weighted.push([i,j,area*rate]);
 }
 const groups=[...new Set(roots)],index=roots.map(r=>groups.indexOf(r));
 const totals=groups.map(()=>0),links=new Map();
 volumes.forEach((v,i)=>totals[index[i]]+=v);
 for(const [i,j,a] of edges){
   const u=Math.min(index[i],index[j]),v=Math.max(index[i],index[j]);
   if(u===v)continue;
   const key=u*32+v;
   if(!links.has(key))links.set(key,[u,v,0]);
   links.get(key)[2]+=a;
 }
 const filled=[...new Set(source.map(i=>index[i]))];
 const limit=solve(totals,[...links.values()],filled,time,external);
 const outside=limit.mass.reduce((s,m,j)=>s+(filled.includes(j)?0:m),0);
 const state=solve(volumes,weighted,source,time,1);
 return {...state,outside,components:groups.length,split:groups.length-new Set(codes).size,
   maxGap:Math.max(...state.concentration.map((c,i)=>Math.abs(c-limit.concentration[index[i]])))};
}
if(typeof module!=="undefined")module.exports={sectionNetwork,bandExchange};
