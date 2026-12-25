"use strict";
const assert=require("node:assert/strict");
const {tissueMesh,shadeTissue}=require("../src/sequence_mesh");
const {sampleIntermediate}=require("../src/intermediate_sample");
const dims=[5,6,7],values=new Uint8Array(210);
for(let z=1;z<=5;z++)for(let y=1;y<=4;y++)for(let x=1;x<=3;x++)values[z*30+y*5+x]=1;
const grid={values,dims,stride:[1,2,3],origin:[0,1,1]};
const mesh=tissueMesh(grid,1,[2,3,4]);
assert.equal(mesh.triangles.length/3,4*(12+15+20));
const edges=new Map();
for(let i=0;i<mesh.triangles.length;i+=3){
 const ids=mesh.triangles.slice(i,i+3);
 assert.equal(new Set(ids).size,3);
 for(let k=0;k<3;k++){
   const a=ids[k],b=ids[(k+1)%3],key=[Math.min(a,b),Math.max(a,b)].join();
   const e=edges.get(key)||[];
   e.push(a<b?1:-1);edges.set(key,e);
 }
}
for(const e of edges.values())assert.deepEqual(e.sort(),[-1,1]);
assert.equal(mesh.vertices.length-edges.size+mesh.triangles.length/3,2);
for(const [i,lo,hi] of [[0,1,7],[1,6,30],[2,10,70]]){
 const v=mesh.vertices.map(p=>p[i]);
 assert.equal(Math.min(...v),lo);assert.equal(Math.max(...v),hi);
}
assert.equal(tissueMesh(grid,2,[1,1,1]).vertices.length,0);
const ctx={canvas:{width:100,height:100},createImageData:()=>({data:new Uint8ClampedArray(40000)}),putImageData(image){this.image=image}};
const project=([x,y,z])=>[10*x,y*3,z,z];
const visible=shadeTissue(ctx,mesh,project,Infinity,.5);
assert.ok(visible>3000);
assert.equal(ctx.image.data[4*(50*100+40)+3],128);
assert.equal(shadeTissue(ctx,mesh,project,0,1),0);
const encoded=[],raw=[];
for(let i=0;i<20;i++){encoded.push(100,i%2);raw.push(...Array(100).fill(i%2))}
encoded.push(0,10);
const s=sampleIntermediate(Uint8Array.from(encoded).buffer,{dims:[500,2,2],size:encoded.length-1,offset:0,counts:[1000,1000]});
assert.deepEqual(s.lattice.stride,[3,1,1]);
assert.deepEqual([...s.lattice.values],raw.filter((_,i)=>i%500%3===2));
console.log("Closed box, winding, anisotropic extents, clipping, opacity and downsampling passed");

// A single isolated sample gives eight vertices at +/- one sixth of
// each sample interval. Its mesh occupies 1/27 of the sample box.
const {meshVolumeDelta}=require("../src/sequence_mesh");
for(const origin of [[0,0,0],[2000,3000,4000]]){
 const unit=tissueMesh({dims:[1,1,1],values:[1],origin,stride:[2,3,4]},1,[3,4,5]);
 assert.ok(Math.abs(unit.volume-24*60/27)<1e-8);
 assert.equal(meshVolumeDelta(unit,24,[3,4,5]),"-96.30%");
 assert.equal(meshVolumeDelta(unit,0,[3,4,5]),"UNKNOWN");
}
assert.equal(meshVolumeDelta({volume:66},1,[3,4,5]),"10.00%");
assert.equal(meshVolumeDelta({volume:-60},1,[3,4,5]),"UNKNOWN");
assert.equal(meshVolumeDelta({volume:NaN},1,[3,4,5]),"UNKNOWN");
console.log("Signed volume, translation, scaling and invalid inputs passed");

const {meshBoundaryAudit,triangleGapSquared}=require("../src/sequence_mesh");
const a=[0,0,0],b=[4,0,0],c=[0,4,0];
assert.equal(triangleGapSquared([1,1,3],a,b,c),9);
assert.equal(triangleGapSquared([3,3,1],a,b,c),3);
assert.equal(triangleGapSquared([-2,-1,0],a,b,c),5);
assert.equal(triangleGapSquared([2,3,0],a,b,b),9);
assert.equal(triangleGapSquared([2,3,0],a,a,a),13);
const flat={vertices:[a,b,c],triangles:[0,1,2]};
assert.deepEqual(meshBoundaryAudit(flat,Array.from({length:20},(_,i)=>[1,1,20-i])),{count:20,median:10,upper:19,max:20});
assert.throws(()=>meshBoundaryAudit(flat,[]));
for(let i=0;i<50;i++){
 const p=[i*7%13-2,i*17%37,i*23%83];
 let best=Infinity;
 for(let j=0;j<mesh.triangles.length;j+=3){
   best=Math.min(best,triangleGapSquared(p,...mesh.triangles.slice(j,j+3).map(id=>mesh.vertices[id])));
 }
 assert.ok(Math.abs(meshBoundaryAudit(mesh,[p]).max-Math.sqrt(best))<1e-10);
}
console.log("Triangle interiors, edges, vertices, degeneracy, ranks and 50 exhaustive comparisons passed");

const {sourceCellMesh}=require("../src/sequence_mesh");
const {boundaryRows,facePosition}=require("../src/sequence_surface");
// One cell at the origin is missed by the 500-wide centred lattice.
const single=Uint8Array.from([1,1,...Array(15).fill([127,0]).flat(),94,0,0,10]);
const spec={dims:[500,2,2],size:single.length-1,offset:0,counts:[1999,1],step:[2,3,7]};
const decoded=sampleIntermediate(single.buffer,spec);
assert.equal(tissueMesh(decoded.lattice,1,spec.step).vertices.length,0);
const restored=sourceCellMesh(decoded.surfaces[1],spec);
assert.equal(restored.volume,42);
assert.equal(restored.triangles.length,36);
assert.throws(()=>sourceCellMesh({n:7,faces:decoded.surfaces[1].faces},spec),/Incomplete/);
const hollow={dims:[3,3,3],step:[2,3,7]};
const rows=boundaryRows(hollow.dims,[1,26]);
rows.push(1,13);rows.push(0,1);rows.push(1,13);
const shell=rows.result()[1],shellMesh=sourceCellMesh(shell,hollow);
assert.equal(shell.n,60);
assert.equal(shellMesh.volume,26*42);
assert.equal(meshBoundaryAudit(shellMesh,Array.from(shell.faces,v=>facePosition(v,hollow))).max,0);
console.log("Recovered missed cell, rejected incomplete boundary and preserved cavity volume and all 60 face centres");

const {sourceRectangles}=require("../src/sequence_mesh");
function compareRuns(dims,values){
 const counts=[0,0,0],model={dims,step:[2,3,5]};
 for(const v of values)counts[v]++;
 const exact=boundaryRows(dims,counts,100000),compressed=boundaryRows(dims,counts,1,350000);
 for(const v of values){exact.push(v,1);compressed.push(v,1)}
 const all=exact.result(),sparse=compressed.result();
 for(const id of [1,2]){
   if(!counts[id])continue;
   const s=sparse[id],r=sourceRectangles(s,model),m=sourceCellMesh(s,model,r);
   assert.equal(m.volume,30*counts[id]);
   assert.ok(meshBoundaryAudit(m,Array.from(all[id].faces,v=>facePosition(v,model))).max<1e-10);
   const expanded=[];
   for(const {face,n,height} of r){
     const row=Math.floor(face%6/2)===1?dims[0]*dims[1]:dims[0];
     for(let j=0;j<height;j++)for(let k=0;k<n;k++)expanded.push(face+6*(j*row+k));
   }
   assert.deepEqual(expanded.sort((a,b)=>a-b),Array.from(all[id].faces).sort((a,b)=>a-b));
 }
}
compareRuns([5,4,3],Array(60).fill(1));
compareRuns([3,3,3],Array.from({length:27},(_,i)=>i===13?0:1));
let state=84;
for(let i=0;i<12;i++)compareRuns([5,4,3],Array.from({length:60},()=>((state=Math.imul(state,1664525)+1013904223)>>>0)%3));
const overflow=boundaryRows([4,4,4],[0,64],1,5);
overflow.push(1,64);
assert.equal(overflow.result()[1].runs,undefined);
const long=boundaryRows([4096,1,1],[0,4096],1,10);
long.push(1,4096);
const line=long.result()[1],model={dims:[4096,1,1],step:[1,1,1]};
assert.equal(sourceCellMesh(line,model,sourceRectangles(line,model)).volume,4096);
assert.throws(()=>sourceRectangles({...line,n:line.n+1},model),/Incomplete/);
console.log("Rectangle expansion, cavities, mixed labels, span limits and full-width rows passed");

// A large cuboid exceeds the measurement reservoir but fits the run budget.
const block={dims:[320,240,200],step:[0.3,0.6,1.2]};
const solid=boundaryRows(block.dims,[0,320*240*200],12000,350000);
solid.push(1,320*240*200);
const outer=solid.result()[1];
assert.equal(outer.n,377600);
assert.equal(outer.faces.length,12000);
const joined=sourceCellMesh(outer,block,sourceRectangles(outer,block));
assert.ok(joined.vertices.length<joined.triangles.length/3*2);
assert.ok(Math.abs(joined.volume-320*240*200*.3*.6*1.2)<1e-6);
console.log("377600 source faces compressed to",joined.triangles.length/3,"triangles and",joined.vertices.length,"shared corners");

const {runSurface}=require("../src/sequence_mesh");
const reduced=boundaryRows(hollow.dims,[1,26],1,100);
reduced.push(1,13);reduced.push(0,1);reduced.push(1,13);
const spans=reduced.result()[1],streamed=runSurface(spans,hollow,shell.faces);
assert.equal(streamed.volume,shellMesh.volume);
assert.throws(()=>runSurface(spans,hollow,[6*13]),/Inconsistent/);
assert.throws(()=>runSurface({...spans,runs:spans.runs.slice(1)},hollow,[]),/Inconsistent/);
const oblique=([x,y,z])=>[20.25+7*x+z*.5,24.125+5*y-z*.25,z-x*.5+y*.25,z/7];
for(const cut of [Infinity,1.5,.5]){
 const pixels=shadeTissue(ctx,shellMesh,oblique,cut,.75),reference=ctx.image.data;
 assert.ok(pixels>1000);
 assert.equal(shadeTissue(ctx,streamed,oblique,cut,.75),pixels);
 assert.deepEqual(ctx.image.data,reference);
}
console.log("Streamed cavity volume, missing faces and pixel agreement at three cuts passed");
