"use strict";
const assert=require("node:assert/strict");
const {slices}=require("../src/slice_decode");
const {stageMaterials}=require("../src/stage_materials");
const dims=[23,17,9],g={dims,entries:{2:{}}};
const grid=Array.from({length:23*17*9},(_,i)=>i===999?255:i%11===0?0:i%7===0?2:i%4===0?3:1);
const data=[];
for(let i=0;i<grid.length;i+=127){
 const chunk=grid.slice(i,i+127);
 data.push(128+chunk.length,...chunk);
}
data.push(0);
const header=Buffer.from("define Lattice "+dims.join(" ")+"\nLattice { byte Labels } @1(HxByteRLE,"+data.length+")\n# Data section follows\n@1\n");
const raw=Buffer.concat([header,Buffer.from(data)]);
const out=stageMaterials(raw,g,slices);
assert.deepEqual(Object.keys(out),["1","3","255"]);
for(const [code,item] of Object.entries(out)){
 const indices=grid.flatMap((v,i)=>v===+code?[i]:[]);
 assert.equal(item.count,indices.length);
 const limit=Math.min(indices.length,768);
 assert.equal(item.points.length,3*limit);
 for(let j=0;j<limit;j++){
   const idx=indices[Math.floor((j+.5)*indices.length/limit)];
   const p=[(idx%23+.5)/23,(Math.floor(idx/23)%17+.5)/17,(Math.floor(idx/391)+.5)/9];
   assert.deepEqual([...item.points.slice(3*j,3*j+3)],p.map(Math.fround));
 }
}
assert.throws(()=>stageMaterials(raw.subarray(0,-1),g,slices));
console.log("PASS sampled ranks, coordinates, shared and zero exclusions, singleton, truncated input");
const indexed=stageMaterials(raw,g,slices,[],null,true);
for(const [code,item] of Object.entries(indexed)){
 const {blocks,used}=item.runs, recovered=[];
 for(let j=0;j<used;j+=2){
   const b=blocks[j>>>16],start=b[j%65536],n=b[j%65536+1];
   assert(start%dims[0]+n<=dims[0]);
   for(let i=0;i<n;i++)recovered.push(start+i);
 }
 assert.deepEqual(recovered,grid.flatMap((v,i)=>v===+code?[i]:[]));
 assert.deepEqual(item.points,out[code].points);
 assert.equal(out[code].runs,undefined);
}
const big={dims:[3,40000,1],entries:{}};
const bytes=Buffer.from("define Lattice 3 40000 1\nLattice { byte Labels } @1(HxByteRLE,1)\n# Data section follows\n@1\nx");
const large=stageMaterials(bytes,big,(_,w,d,visit)=>visit(new Uint8Array(w).fill(7),0),[],null,true);
assert.equal(large[7].runs.used,80000);
assert.equal(large[7].runs.blocks[1][0],98304);
assert.equal(large[7].runs.blocks[1].at(-2),119997);
console.log("PASS complete horizontal reconstruction, row splits and run block transition");
