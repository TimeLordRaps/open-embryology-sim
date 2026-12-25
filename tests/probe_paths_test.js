"use strict";
const assert=require("node:assert/strict");
const {probeDistances,depthPatch}=require("../src/voxel_transport");
const mask=new Uint8Array(27);
for(const i of [2,3,4,8,13,22])mask[i]=1;
const dist=probeDistances(mask,3,3);
assert.deepEqual([2,3,4,8,13,22].map(i=>dist[i]),[-1,0,1,-1,2,3]);
assert.throws(()=>probeDistances(mask,3,1),RangeError);
const width=17,plane=width*width,k=7*plane+8*width+8;
const values=new Uint8Array(17*plane);
values[k]=4;
// A laterally invariant upper layer, then an island separated by an empty layer.
values.fill(3,8*plane,9*plane);
values[k+3*plane]=4;
const run=()=>depthPatch(values,[17,17,17],[10,10,10],{labels:[4,3],face:{lowerIndex:k}});
const isolated=run();
for(const s of isolated.directionScreen){
 assert.equal(s.result,"UNKNOWN");
 assert(s.fixed.includes("changes disconnected from probe"));
}
for(const s of isolated.scenarios.slice(1)){
 assert.equal(s.changedCells,2);
 assert.equal(s.reachableChanges,0);
 assert.equal(s.nearestSteps,null);
 assert.equal(s.control.change,0);
}
values[k+2*plane]=3;
for(const s of run().scenarios.slice(1)){
 assert.equal(s.reachableChanges,4);
 assert.equal(s.nearestSteps,2);
}
console.log("PASS isolated and reconnected changes, row edges and missing probe");

// A separate context island must not contribute inventory to the inspected pool.
{
 const cells=new Uint8Array(plane*width);
 cells[k]=1;
 cells[k+plane]=2;
 const contact=()=>depthPatch(cells,[width,width,width],[10,10,10],
   {labels:[1,2],face:{lowerIndex:k}},1,[.2,.05],3).reaction.contactPool;
 const first=contact();
 cells[k+plane+2]=2;
 assert.deepEqual(contact(),first);
 cells[k+plane+1]=2;
 assert.equal(contact().poolCells,3);
 cells[k+1]=2;
 assert.equal(contact().sharedFaces,2);
 assert.equal(contact().contactCells,1);
 console.log("PASS detached pool, reconnected pool and multiple shared faces");
}
