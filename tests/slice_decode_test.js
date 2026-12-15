"use strict";
const assert=require("node:assert/strict");
const {slices}=require("../src/slice_decode");
const blocks=[],refs=[];
slices(Uint8Array.from([4,9,133,1,2,3,4,5,0]),3,3,(plane,z)=>{
 assert.equal(z,blocks.length);
 blocks.push([...plane]);
 refs.push(plane);
});
assert.deepEqual(blocks,[[9,9,9],[9,1,2],[3,4,5]]);
assert.equal(new Set(refs).size,1);
for(const stream of [[],[0],[2,1,0],[4,1,0],[3,1],[3,1,2],[131,1,2,0],[128,0],[0,2,3,0]]){
 assert.throws(()=>slices(Uint8Array.from(stream),3,1,()=>{}));
}
for(const area of [0,1.5,4096**2+1])assert.throws(()=>slices([0],area,1,()=>{}),RangeError);
console.log("PASS plane reuse, crossing literal and repeat runs, framing, geometry and size");
