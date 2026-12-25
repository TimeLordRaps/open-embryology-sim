"use strict";
const assert=require("node:assert/strict");
const {localShape}=require("../src/stage_local_surface");
function fixture(pairs){
 const runs={blocks:[Uint32Array.from(pairs)],used:pairs.length};
 return {section:{dims:[5,5,5],extent:[5,10,15]},tissues:[{code:"7",runs}]};
}
const full=fixture([0,125]),middle=[2,2,2];
let s=localShape(full,middle,7,1);
assert.equal(s.volume,27);
assert.deepEqual(s.pitch,[1,2,3]);
assert.deepEqual(s.counts,[0,54,0]);
assert.deepEqual(localShape(full,[0,0,0],7,1).counts,[0,12,12]);
assert.deepEqual(localShape(full,middle,7).counts,[0,0,150]);
assert.deepEqual(localShape(fixture([62,1]),middle,7,0).counts,[6,0,0]);
assert.deepEqual(localShape(fixture([62,2]),middle,7,0).counts,[5,1,0]);
assert.deepEqual(localShape(fixture([0,62,63,62]),[1,2,2],7).counts,[6,0,150]);
assert.throws(()=>localShape(fixture([1,1]),middle,7));
assert.throws(()=>localShape(full,middle,0));
assert.throws(()=>localShape(full,middle,7,16));
console.log("PASS local surfaces, cavities, file edges, crop continuations and missing centres");

// Shared edges, corners and adjacent linear indices across row boundaries
// must not create paths. The cursor may be in the smaller component.
function fromCells(indices){
 return fixture(indices.slice().sort((a,b)=>a-b).flatMap(i=>[i,1]));
}
for(const [seed,other] of [[62,68],[62,93],[64,65],[74,75]]){
 const grid=[seed%5,Math.floor(seed/5)%5,Math.floor(seed/25)];
 const piece=localShape(fromCells([seed,other]),grid,7,15,true);
 assert.deepEqual([piece.connected,piece.total,piece.pieces,piece.volume],[1,2,2,1]);
}
const split=fromCells([0,1,2,3,62,63,68,93]);
const isolated=localShape(split,middle,7,15,true);
assert.deepEqual([isolated.volume,isolated.pieces,isolated.total],[4,2,8]);
assert.deepEqual(isolated.counts,[18,0,0]);
assert.equal(localShape(split,middle,7).volume,8);
assert.deepEqual(localShape(split,[0,0,0],7,15,true).counts,[9,0,9]);
// Two arms inside the crop reconnect through the row at y=0.
const arch=fromCells([62,61,56,51,52,53,58]);
const arm=localShape(arch,middle,7,1,true);
assert.deepEqual([arm.connected,arm.total,arm.pieces],[3,4,2]);
assert.deepEqual(arm.counts,[13,1,0]);
assert.equal(localShape(arch,middle,7,2,true).connected,7);
assert.throws(()=>localShape(arch,[0,0,0],7,1,true));
console.log("PASS isolated pieces, edge and corner contact, row wrapping and paths outside the crop");

const {specimenTrace}=require("../src/stage_local_surface");
// Maximal row runs form a bridge outside the crop and a separate corner cell.
const bridged=fixture([51,3,56,1,58,1,61,2,93,1]);
const trace=specimenTrace(bridged,7);
const linked=localShape(bridged,middle,7,1,true,trace);
assert.equal(linked.pieces,3);
assert.equal(linked.connected,3);
assert.equal(linked.total,5);
assert.equal(linked.volume,4);
assert.deepEqual(linked.counts,[18,2,0]);
assert.equal(linked.whole.pieces,2);
assert.equal(linked.whole.cells,7);
assert.equal(linked.whole.components,2);
assert.equal(localShape(bridged,[3,3,3],7,1,true,trace).volume,1);
assert.throws(()=>localShape(arch,middle,7,1,true,trace),/Wrong specimen/);
console.log("PASS full-grid reconnection, excluded diagonal, cursor changes and stale trace rejection");

const {componentOverview}=require("../src/stage_local_surface");
const overview=componentOverview(trace,linked.whole.id,middle,2);
assert.deepEqual(overview.low,[1,0,2]);
assert.deepEqual(overview.span,[3,3,1]);
assert.deepEqual(overview.step,[2,2,1]);
assert.deepEqual(overview.size,[1.5,1.5,1]);
assert.deepEqual(overview.pitch,[2,4,3]);
assert.deepEqual([...overview.counts],[3,2,2,0]);
assert.deepEqual(overview.center,[.25,.75,0]);
assert.equal(overview.blocks,3);
assert.equal(overview.faces.length,14);
assert.throws(()=>componentOverview(trace,linked.whole.id,[3,3,3]));
assert.throws(()=>componentOverview(trace,linked.whole.id,middle,0));
const dense=[],pairs=[];
for(let z=0;z<13;z++)for(let y=0;y<37;y++){
 const start=(z+y)%8,n=75-(y%10);
 pairs.push(start+91*(y+37*z),n);
 for(let x=start;x<start+n;x++)dense.push([x,y,z]);
}
const model={section:{dims:[91,37,13],extent:[91,74,13]},tissues:[{code:1,runs:{blocks:[pairs],used:pairs.length}}]};
const partition=specimenTrace(model,1);
for(const cap of [1,4,11,64]){
 const view=componentOverview(partition,0,[12,0,0],cap);
 const expected=new Uint32Array(view.counts.length);
 for(const point of dense){
   const [x,y,z]=point.map((n,i)=>Math.floor(n/view.step[i]));
   expected[x+view.bins[0]*(y+view.bins[1]*z)]++;
 }
 assert.deepEqual(view.counts,expected);
 assert.equal(view.cells,dense.length);
 assert.ok(view.bins.every(n=>n<=cap));
}
console.log("PASS component overview, individual block populations, cursor, clipped edges and unrelated components");
