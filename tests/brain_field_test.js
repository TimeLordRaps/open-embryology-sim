"use strict";
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const context=vm.createContext({Uint8Array});
for(const file of ["src/brain_grid.js","src/brain_points.js","src/brain_field.js"])vm.runInContext(fs.readFileSync(file,"utf8"),context);
const {residualGrid,sampleResidual}=context;
// A synthetic grid whose sides minus one are multiples of the 12 x 16 x 14 block lattice, so that
// the middle cell is a lattice node. The CHN template grid size is read from a label map header at
// run time and is not written in the repository (src/brain_grid.js).
const {width:W,height:H,depth:D,size}=context.setBrainGrid([25,33,29]);
assert.equal(residualGrid([],1),null);
const p=[(W-1)/2,(H-1)/2,(D-1)/2],volume=new Uint8Array(size);
for(let i=0;i<volume.length;i+=31)volume[i]=i%10;
const identity=residualGrid([{code:1,moved:p,target:p}],.8);
assert.equal(identity.bound,0);
assert.deepEqual(sampleResidual(identity,volume),volume);
const anchors=[{code:1,moved:p,target:[W-5,p[1],p[2]]},{code:2,moved:[p[0]+11,p[1],p[2]],target:[1,p[1],p[2]]}];
const field=residualGrid(anchors,.8);
assert.ok(field.gain<1&&Math.abs(field.bound-.45)<1e-12);
for(let z=0;z<=14;z++)for(let y=0;y<=16;y++)for(let x=0;x<=12;x++){
 const v=field.nodes[x+13*y+221*z];
 assert.ok(Math.hypot(...v)*.8<=3.000001);
 if(!x||!y||!z||x===12||y===16||z===14)assert.equal(Math.hypot(...v),0);
}
const output=sampleResidual(field,volume);
assert.ok(output.some((v,i)=>v!==volume[i]));
assert.throws(()=>sampleResidual({...field,bound:1},volume));
console.log("PASS identity, displacement cap, slope limiter, fixed faces, nontrivial resampling and unsafe bound rejection");
// A 0.6 cell displacement becomes 0.4 in the original grid after scaling.
// Rounding before composing would incorrectly move the central sample.
const indices=Uint32Array.from({length:volume.length},(_,i)=>i);
const nodes=identity.nodes.map(v=>Array.from(v));
nodes[6+13*8+221*7]=[.6,-.9,1.2];
const composed=sampleResidual({nodes,bound:.25},indices,1.5);
const at=(x,y,z)=>x+W*(y+H*z);
assert.equal(composed[at(12,16,14)],at(12,15,15));
// Corners do not move; scaling by 1.5 about the middle cell (12, 16, 14) takes them to these cells.
assert.equal(composed[at(0,0,0)],at(4,5,5));
assert.equal(composed[at(24,32,28)],at(20,27,23));
for(const invalid of [NaN,Infinity,0,.99])assert.throws(()=>sampleResidual(identity,volume,invalid));
console.log("PASS combined sampling, fixed corners and invalid expansion rejection");
