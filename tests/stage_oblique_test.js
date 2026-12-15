"use strict";
const assert=require("node:assert/strict");
const {obliqueFrame}=require("../src/stage_oblique");
const dims=[7,5,4],width=35,height=29;
const cells=[],tissues=[];
for(const code of [2,255]){
 const pairs=[];
 for(let z=0;z<4;z++)for(let y=0;y<5;y++){
   const x=code===2?(z+y)%2:4,n=code===2?2:3;
   if((z+2*y+code)%4===0)continue;
   const start=x+7*(y+5*z);
   pairs.push(start,n);
   for(let j=0;j<n;j++)cells.push({at:[x+j,y,z],code,index:start+j});
 }
 tissues.push({code,runs:{used:pairs.length,blocks:[pairs]}});
}
// Independent reference: intersect every single cell box in physical coordinates.
let checked=0;
function compare(yaw,tilt,extent,keep,visible){
 const frame=obliqueFrame({dims,extent,tissues:tissues.filter(t=>visible.includes(t.code)),width,height,yaw,tilt,keep});
 const pitch=extent.map((n,i)=>n/dims[i]),scale=height*.9/Math.hypot(...extent);
 const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(tilt),v=Math.sin(tilt);
 const ray=[-s*u,-v,-c*u].map(n=>Math.abs(n)<1e-14?0:n);
 let hits=0;
 for(let py=0;py<height;py++)for(let px=0;px<width;px++){
   const i=px+width*py,a=(px+.5-width/2)/scale,b=(py+.5-height/2)/scale;
   const base=[a*c-b*s*v,b*u,-a*s-b*c*v];
   let front=Infinity,winner=-1,label=0;
   for(const cell of cells){
     if(cell.at[2]>=keep||!visible.includes(cell.code))continue;
     let start=-Infinity,end=Infinity;
     for(let k=0;k<3;k++){
       const lo=(cell.at[k]-dims[k]/2)*pitch[k]-base[k],hi=lo+pitch[k];
       if(ray[k]===0){if(lo>0||hi<=0)end=-Infinity;continue}
       const times=[lo/ray[k],hi/ray[k]];
       start=Math.max(start,Math.min(...times));end=Math.min(end,Math.max(...times));
     }
     if(start<end&&start<front){front=start;winner=cell.index;label=cell.code}
   }
   assert.equal(frame.hits[i],winner,JSON.stringify({px,py,yaw,tilt,keep,extent}));
   assert.equal(frame.codes[i],label);
   if(winner>=0){hits++;assert.ok(Math.abs(frame.distance[i]-front*scale)<1e-5)}
   checked++;
 }
 assert.equal(frame.visible,hits);
}
for(const [yaw,tilt] of [[0,0],[Math.PI,0],[Math.PI/2,0],[-Math.PI/2,0],[.62,-.4],[-1.1,.87],[2.33,1.55],[-2.72,-1.44]]){
 for(const extent of [[7,5,4],[2.8,10,3]])for(const keep of [1,4])
   for(const selected of [[2,255],[255],[]])compare(yaw,tilt,extent,keep,selected);
}
console.log("PASS",checked,"orthographic rays against individual cell intersections");

const {rayCoverage}=require("../src/stage_oblique");
assert.deepEqual(rayCoverage({width:6,height:3,codes:Uint8Array.from([
 2,0,0, 0,0,0,
 0,0,0, 2,2,255,
 0,0,2, 0,0,0
])}),{centres:1,mixed:1,extra:[0]});
assert.throws(()=>rayCoverage({width:4,height:3,codes:new Uint8Array(12)}));
for(const [yaw,tilt] of [[.62,-.4],[0,0],[1.9,.81],[-2.1,-.78]]){
 const args={dims,extent:[7,4,9],width,height,yaw,tilt,tissues,keep:3};
 const standard=obliqueFrame(args);
 const fine=obliqueFrame({...args,width:width*3,height:height*3});
 const metrics=rayCoverage(fine);
 assert.equal(metrics.centres,standard.visible);
 let mixed=0,extra=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const center=(3*y+1)*fine.width+3*x+1;
   assert.equal(fine.hits[center],standard.hits[y*width+x]);
   const found=new Set();
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
     found.add(fine.codes[center+dy*fine.width+dx]);
   found.delete(0);
   if(found.size>1)mixed++;
   if(found.size&&!fine.codes[center]){
     const sample=metrics.extra[extra++];
     assert.ok(fine.hits[sample]>=0);
     assert.equal(Math.floor(sample/fine.width/3),y);
     assert.equal(Math.floor(sample%fine.width/3),x);
   }
 }
 assert.equal(metrics.mixed,mixed);
 assert.equal(metrics.extra.length,extra);
}
console.log("PASS nested centre coordinates, missed rays and mixed-code groups");

function equivalent(args){
 const reference=obliqueFrame({...args,skip:false}),fast=obliqueFrame(args);
 for(const key of ["hits","codes","distance"]){
   const i=reference[key].findIndex((v,i)=>v!==fast[key][i]);
   assert.equal(i,-1,JSON.stringify({key,i,yaw:args.yaw,tilt:args.tilt,keep:args.keep,
     expected:reference[key][i],actual:fast[key][i]}));
 }
}
let state=478;
function random(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
const wide=[47,65,53],pairs=[];
for(let z=0;z<53;z++)for(let y=0;y<65;y++){
 if((y>>4)===(z>>4)||random()<.87)continue;
 const x=random()<.5?0:39;
 pairs.push((65*z+y)*47+x,8);
}
const sparse=[{code:255,runs:{used:pairs.length,blocks:[Uint32Array.from(pairs)]}}];
const fixed=[0,Math.PI/2,-Math.PI/2,Math.PI,Math.PI/4,-Math.PI/4,1e-12];
for(let j=0;j<180;j++){
 const yaw=j<49?fixed[j%7]:random()*Math.PI*2;
 const tilt=j<49?fixed[Math.floor(j/7)]:random()*3-1.5;
 equivalent({dims:wide,extent:j%2?wide:[12,89,4],tissues:sparse,yaw,tilt,
   width:53,height:45,keep:[15,16,17,31,32,33,53][j%7]});
}
console.log("PASS 180 sparse and clipped views against row traversal, including tile boundaries");
