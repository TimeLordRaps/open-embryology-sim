"use strict";
// Build two complete candidate networks. Only the selected block differs.
function gapNetworks(grid,output,experiment,stack,refs,pitch){
 const [w,h,d]=grid.dims,cells=w*h*d;
 if(!stack.length||stack.length!==refs.length||stack.length>d-2||
    pitch.length!==3||pitch.some(x=>!Number.isFinite(x)||x<=0))throw Error("Invalid block");
 const ids=Object.keys(grid.entries).map(Number).sort((a,b)=>grid.entries[a].name<grid.entries[b].name?-1:1);
 const names=ids.map(id=>grid.entries[id].name);
 const changes=new Float64Array(256);
 for(let z=0;z<stack.length;z++){
   const a=stack[z],b=refs[z];
   if(a.length!==w*h||b.length!==w*h)throw Error("Missing plane");
   for(let i=0;i<a.length;i++)if(a[i]!==b[i]){
     changes[a[i]]--;changes[b[i]]++;
   }
 }
 const original=names.map(name=>output.labels[name].count);
 const rebuilt=original.map((v,j)=>v+changes[ids[j]]);
 const norm=Math.cbrt(cells*pitch[0]*pitch[1]*pitch[2])**2;
 const networks=[original,rebuilt].map((counts,index)=>{
   if(counts.some(v=>!Number.isSafeInteger(v)||v<0)||counts.reduce((s,v)=>s+v,0)>cells)
     throw Error("Invalid tissue volumes");
   const edges=[];
   for(const {i,j,a,b,f} of experiment.interfaces){
     if(names[i]!==a||names[j]!==b)throw Error("Candidate mismatch");
     const faces=index?f:output.faces[ids[i]][ids[j]];
     if(!faces)continue;
     const area=faces.reduce((s,v,k)=>s+v*pitch[(k+1)%3]*pitch[(k+2)%3],0)/norm;
     if(area>0)edges.push([i,j,area]);
   }
   return {volumes:counts.map(v=>v/cells),edges};
 });
 if(experiment.interfaces.length!==ids.length*(ids.length-1)/2)throw Error("Missing pairs");
 const lost=names.filter((_,i)=>!rebuilt[i]);
 if(lost.join("|")!==experiment.lost.join("|"))throw Error("Volume and surface disagreement");
 return {names,ids,networks,lost};
}
function gapEvolution(set,source,time,coupling,solve){
 if(set.lost.length)return null;
 return set.networks.map(({volumes,edges})=>solve(volumes,edges,source,time,coupling));
}
if(typeof module!=="undefined")module.exports={gapNetworks,gapEvolution};
