"use strict";
const assert=require("node:assert/strict");
const {boundary}=require("../src/label_surface");
const {boundaryRows,facePosition,surfaceGap}=require("../src/sequence_surface");
let seed=231;
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed}
let checked=0;
function check(dims,values){
 const [w,h]=dims,counts=[0,0,0,0];
 for(const v of values)counts[v]++;
 const counter=boundaryRows(dims,counts);
 for(let i=0;i<values.length;){
   let n=1;
   while(i+n<values.length&&values[i+n]===values[i]&&n<7)n++;
   counter.push(values[i],n);i+=n;
 }
 const surfaces=counter.result();
 for(let k=1;k<=3;k++){
   const s=surfaces[k],direct=boundary(values,dims,k);
   const faces=direct.faces.map(([[x,y,z],axis,sign])=>6*(x+w*(y+h*z))+axis*2+Number(sign>0));
   assert.equal(s.crop,direct.cropped);
   assert.deepEqual(s.axes,direct.counts);
   assert.equal(s.n,faces.length);
   assert.deepEqual([...s.faces].sort((a,b)=>a-b),faces.sort((a,b)=>a-b));
   checked++;
 }
}
check([3,3,3],Array.from({length:27},(_,i)=>i===13?0:1));
check([1,1,1],[2]);
for(let trial=0;trial<60;trial++){
 const dims=[2+rand()%8,2+rand()%9,2+rand()%7];
 check(dims,Array.from({length:dims.reduce((a,b)=>a*b)},()=>rand()>>>30));
}
const m={dims:[1100,1800,1000],step:[2,3,4]};  // synthetic large grid: face indices beyond 2**32
const last=m.dims.reduce((a,b)=>a*b)-1;
assert.deepEqual(facePosition(last*6+5,m),[2198,5397,3998]);
assert.equal(surfaceGap([[0,0,0],[2,0,0]],[[0,0,0]]),.5);
assert.equal(surfaceGap([[0,0,0]],[[3,4,0]]),5);
assert.throws(()=>surfaceGap([],[[0,0,0]]));
console.log(checked,"boundary comparisons, large indices and asymmetric point sets passed");
const {spreadFaces}=require("../src/sequence_surface");
assert.deepEqual(spreadFaces([0,1,2,3,4,5,6,7],2),[2,6]);
assert.deepEqual(spreadFaces([8,7,6],10),[8,7,6]);
const capped=boundaryRows([4,4,4],[0,64],5);
capped.push(1,64);
const cube=capped.result()[1];
assert.equal(cube.n,96);
assert.equal(cube.crop,96);
assert.equal(new Set(cube.faces).size,5);
