"use strict";
// Axial finite-volume approximation. Same-label links have conductance
// proportional to area / normal separation. Between-label areas are unchanged.
function axialNetwork(net,nodes,dims,extent){
 const pitch=extent[2]/dims[2]/Math.cbrt(extent[0]*extent[1]*extent[2]);
 if(!(pitch>0)||!Number.isFinite(pitch)||nodes.length!==net.codes.length)
   throw RangeError("Invalid section scale");
 const edges=net.edges.map(([i,j,area])=>{
   if(net.codes[i]!==net.codes[j])return [i,j,area];
   const a=nodes[i],b=nodes[j];
   if(a.block&&b.block){
     const axis=a.block.findIndex((v,k)=>v!==b.block[k]);
     const delta=(a.sum[axis]/a.count-b.sum[axis]/b.count)*Math.sign(a.block[axis]-b.block[axis]);
     const distance=delta*extent[axis]/dims[axis]/Math.cbrt(extent[0]*extent[1]*extent[2]);
     if(!Number.isFinite(distance)||distance<=0||delta<1)throw RangeError("Invalid block distance");
     return [i,j,area/distance];
   }
   const delta=(a.sumDepth/a.count-b.sumDepth/b.count)*Math.sign(a.band-b.band);
   if(Math.abs(a.band-b.band)!==1||!Number.isFinite(delta)||delta<1)
     throw RangeError("Invalid section separation");
   return [i,j,area/(pitch*delta)];
 });
 return {...net,edges,axial:true};
}
if(typeof module!=="undefined")module.exports={axialNetwork};
