"use strict";
const assert=require("node:assert/strict");
// A synthetic grid: the CHN template grid size is read from a label map header at run time and
// is not written in the repository (src/brain_grid.js).
const {setBrainGrid}=require("../src/brain_grid");
const {atlasMarginals,warpBrainAtlas}=require("../src/brain_warp");
const {width:W,height:H,size}=setBrainGrid([80,90,150]);
const a=new Uint8Array(size),b=a.slice();
assert.equal(warpBrainAtlas(a,b),null);
assert.throws(()=>atlasMarginals(new Uint8Array(10)));
const index=(x,y,z)=>x+W*(y+H*z);
for(let i=0;i<12;i++){
 a[index(1+i,42,145)]=i%2+1;
 b[index(50+2*i,80,30)]=6;
 b[index(51+2*i,80,30)]=6;
}
for(const edges of atlasMarginals(a)){
 assert.equal(edges[0],0);
 assert.equal(edges.at(-1),1);
 assert.ok(edges.every((v,i)=>!i||v>edges[i-1]));
}
assert.deepEqual(warpBrainAtlas(a,a),a);
const result=warpBrainAtlas(a,b);
for(let i=0;i<24;i++)assert.equal(result[index(50+i,80,30)],Math.floor(i/2)%2+1);
assert.deepEqual(warpBrainAtlas(a,b.map(v=>v?9:0)),result);
console.log("PASS empty, malformed, monotonic edges, identity, expansion, target label permutation");
