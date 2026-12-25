"use strict";
const assert=require("node:assert/strict");
const {assemblyIndex,assemblyShape}=require("../src/stage_assembly");
const tissue=(code,...entries)=>({code,runs:{blocks:[Uint32Array.from(entries)],used:entries.length}});
const plane={section:{dims:[5,3,3],extent:[5,6,9]},tissues:[
 tissue(1,0,1,2,3,44,1),tissue(3,1,1,10,1),tissue(7,30,1)
]};
const index=assemblyIndex(plane,2);
assert.deepEqual(index.totals,[5,2,1]);
assert.deepEqual(index.step,[3,2,2]);
assert.deepEqual(index.pitch,[3,4,6]);
assert.deepEqual(index.size,[5/3,1.5,1.5]);
assert.deepEqual([...index.masks],[3,1,2,0,4,0,0,1]);
const full=assemblyShape(index,7,2);
assert.equal(full.volume,5);
assert.equal(full.mixed,1);
assert.equal(full.faces.length,24);
assert.ok(full.faces.some(f=>f[3]===10));
const subset=assemblyShape(index,5,1);
assert.equal(subset.volume,2);
assert.equal(subset.mixed,0);
assert.ok(subset.faces.every(f=>f[3]===0));
assert.equal(assemblyShape(index,0,2).faces.length,0);
assert.deepEqual(assemblyShape(index,7,2),full);
assert.throws(()=>assemblyShape(index,7,3));
assert.throws(()=>assemblyIndex({...plane,tissues:[tissue(1,4,2)]}));
assert.throws(()=>assemblyIndex({...plane,tissues:[tissue(1,0,1),tissue(1,1,1)]}));
console.log("PASS shared grid, mixed blocks, disconnected pieces, anisotropic pitch, clipping, filtering and restoration");

// Cross every 32-bit word boundary, including the signed high bit.
const many={section:{dims:[255,1,1],extent:[255,1,1]},
 tissues:Array.from({length:255},(_,i)=>tissue(i+1,i,1))};
const wide=assemblyIndex(many);
assert.equal(wide.words,8);
for(let i=0;i<255;i++){
 const visible=new Uint32Array(8);
 visible[i>>>5]=1<<(i%32);
 const shape=assemblyShape(wide,visible,1);
 assert.equal(shape.volume,1);
 assert.equal(shape.mixed,0);
 assert.ok(shape.faces.every(f=>f[3]===i&&f[0][0]===Math.floor(i/4)));
}
const one=assemblyIndex(many,1);
const bits=new Uint32Array(8);
bits[0]=1<<31;bits[7]=1<<30;
const overlap=assemblyShape(one,bits,1);
assert.equal(overlap.mixed,1);
assert.ok(overlap.faces.every(f=>f[3]===255));
assert.throws(()=>assemblyShape(one,1,1),/Incomplete visibility/);
assert.throws(()=>assemblyIndex({...plane,tissues:[tissue(256,0,1)]}));
console.log("PASS independent selection of 255 codes, cross-word overlap and invalid masks");
