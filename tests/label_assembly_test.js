"use strict";
const assert=require("node:assert/strict");
const {firstLabel}=require("../src/label_assembly");
const block=Uint16Array.from([1,2,3,4,5,6,7,8]);
const trace=(point,direction,limit=2)=>firstLabel(block,[2,2,2],limit,point,direction)?.id;
assert.equal(trace([.5,.5,1],[0,0,-1]),5);
assert.equal(trace([.5,.5,1],[0,0,-1],1),1);
assert.equal(trace([.5,.5,1],[0,0,1]),1);
assert.equal(trace([2,.5,1],[0,0,1]),undefined);
assert.equal(trace([1,1,1],[-1,-1,-1]),8);
block[7]=0;
assert.equal(trace([1,1,1],[-1,-1,-1]),1);
assert.equal(trace([1,1.5,1.5],[-1,0,0]),7);
console.log("Assembly traversal passed");
// Independent oracle intersects every nonzero cell separately.
let seed=271;
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32}
const dims=[7,8,9],grid=Uint16Array.from({length:504},(_,i)=>random()<.7?0:i+1);
for(const axis of [2,0,1])for(let k=0;k<1000;k++){
 const origin=dims.map(n=>n*(2*random()-.5)),dir=dims.map(()=>random()-.5);
 const limit=1+Math.floor(random()*dims[axis]);
 let best=Infinity,expected,clipped=Infinity,visible;
 const near=(k%31)-15;
 for(let i=0;i<grid.length;i++){
   if(!grid[i])continue;
   const xyz=[i%7,Math.floor(i/7)%8,Math.floor(i/56)];
   if(xyz[axis]>=limit)continue;
   let start=-Infinity,end=Infinity;
   for(let j=0;j<3;j++){
     const a=(xyz[j]-origin[j])/dir[j],b=(xyz[j]+1-origin[j])/dir[j];
     start=Math.max(start,Math.min(a,b));
     end=Math.min(end,Math.max(a,b));
   }
   if(start<end&&start<best){best=start;expected=grid[i]}
   const cut=Math.max(start,near);
   if(cut<end&&cut<clipped){clipped=cut;visible=grid[i]}
 }
 assert.equal(firstLabel(grid,dims,limit,origin,dir,null,-Infinity,axis)?.id,expected);
 const hit=firstLabel(grid,dims,limit,origin,dir,null,near,axis);
 assert.equal(hit?.id,visible);
 if(hit)assert.ok(Math.abs(hit.depth-clipped)<1e-9);
}
const layers=Uint8Array.of(1,2,3);
const slice=(near,direction=1,only=null)=>firstLabel(layers,[1,1,3],3,[.5,.5,1.5],[0,0,direction],only,near);
assert.equal(slice(-.5).id,2);
assert.equal(slice(.5,-1).id,1);
assert.equal(slice(0).depth,0);
assert.equal(slice(0,1,[1,3]).id,3);
assert.equal(slice(1.5),null);
console.log("3000 independent full and clipped intersections plus exact plane ties passed");
{
const {spatialScore}=require("../src/label_assembly");
const dims=[7,6,5],raw=Uint16Array.from({length:210},(_,i)=>i%7===4?301:(i*37%11)%2);
for(let i=0;i<raw.length;i++){
 const p=[i%7,Math.floor(i/7)%6,Math.floor(i/42)];
 const group=raw.filter((_,j)=>[j%7,Math.floor(j/7)%6,Math.floor(j/42)].every((n,k)=>Math.floor(n/2)===Math.floor(p[k]/2)));
 assert.equal(spatialScore(raw,dims,p,"sample"),group.length===8?group.filter(v=>v!==raw[i]).length:-1);
 const sorted=[-42,-7,-1,1,7,42].map(k=>raw[i+k]).sort((a,b)=>a-b);
 const change=sorted.some((n,j)=>j<3&&n===sorted[j+3]&&n!==raw[i]);
 assert.equal(spatialScore(raw,dims,p,"smooth"),p.some((n,j)=>!n||n===dims[j]-1)?-1:+change);
}
console.log("Spatial scores passed");
}
