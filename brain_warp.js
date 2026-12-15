"use strict";
// Independent monotone coordinate maps. Fit only occupied vs empty cells.
// Mix one percent uniform density into each normalized marginal so empty
// slices have positive width and the continuous map spans the entire grid.
function atlasMarginals(data){
 if(!(data instanceof Uint8Array)||data.length!==135*189*155)throw RangeError("Invalid atlas");
 const axes=[135,189,155].map(n=>new Float64Array(n));
 let total=0;
 for(let z=0,i=0;z<155;z++)for(let y=0;y<189;y++)for(let x=0;x<135;x++,i++){
   if(!data[i])continue;
   axes[0][x]++;axes[1][y]++;axes[2][z]++;total++;
 }
 if(!total)return null;
 return axes.map(axis=>{
   const edges=new Float64Array(axis.length+1);
   let cumulative=0;
   for(let i=0;i<axis.length;i++){
     cumulative+=axis[i];
     edges[i+1]=.99*cumulative/total+.01*(i+1)/axis.length;
   }
   edges[axis.length]=1;
   return edges;
 });
}
function warpBrainAtlas(held,current,payload=held){
 if(payload.length!==held.length)throw RangeError('Grid mismatch');
 const from=atlasMarginals(held),to=atlasMarginals(current);
 if(!from||!to)return null;
 // Inverse sampling at target cell centres. Each source bin owns its left edge.
 const [xs,ys,zs]=to.map((edges,k)=>{
   const indices=new Uint8Array(edges.length-1);
   let j=0;
   for(let i=0;i<indices.length;i++){
     const q=(edges[i]+edges[i+1])/2;
     while(from[k][j+1]<=q)j++;
     indices[i]=j;
   }
   return indices;
 });
 const out=new payload.constructor(held.length);
 for(let z=0,i=0;z<155;z++)for(let y=0;y<189;y++){
   const start=135*(ys[y]+189*zs[z]);
   for(let x=0;x<135;x++)out[i++]=payload[start+xs[x]];
 }
 return out;
}
if(typeof module!=="undefined")module.exports={warpBrainAtlas,atlasMarginals};
