"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {bandPieces}=require("../src/stage_components"),{pieceGraph}=require("../src/stage_piece_graph");
const {indexSections}=require("../src/middle_index"),{faceArea}=require("../src/stage_faces");
const {pieceEvolution}=require("../src/stage_evolution"),{contactNetwork}=require("../src/stage_adaptive");
const ctx=vm.createContext({pieceGraph,bandPieces});
vm.runInContext(fs.readFileSync("src/stage_blocks.js","utf8"),ctx);
for(let axis=0;axis<3;axis++){
 const dims=[6,6,6],entries={1:{axis:2,name:"A"},2:{axis:2,name:"B"}};
 const {result}=indexSections(null,dims,entries,(_,n,d,visit)=>{
   for(let z=0;z<d;z++)visit(Uint8Array.from({length:n},(_,p)=>[p%6,Math.floor(p/6),z][axis]<2?1:2),z);
 });
 const coarse=ctx.blockGraph(result,dims),fine=ctx.blockGraph(result,dims,6);
 fine.parents=ctx.nestedParents(coarse,fine);
 for(const axial of [false,true]){
   const mixed=contactNetwork(fine,coarse,1,dims,[1,1,1],faceArea,axial);
   assert.equal(mixed.refined,18);
   assert.equal(mixed.volumes.length,153);
   const ref={volumes:[1/6,1/6,1/6,1/6,2/6],codes:[1,1,2,2,2],source:[0,1],
     edges:[0,1,2,3].map(i=>[i,i+1,axial?[6,1,6,4][i]:1])};
   const expected=pieceEvolution(ref,.3,.2,.1),actual=pieceEvolution(mixed,.3,.2,.1);
   fine.nodes.forEach((node,i)=>{
     const layer=Math.min(4,node.block[axis]);
     assert(Math.abs(actual.concentration[mixed.projection[i]]-expected.concentration[layer])<1e-12);
   });
 }
 assert.throws(()=>contactNetwork(fine,coarse,3,dims,[1,1,1],faceArea),/Invalid contact/);
 fine.parents[0]=999;
 assert.throws(()=>contactNetwork(fine,coarse,1,dims,[1,1,1],faceArea),/Invalid parent/);
}
console.log("PASS mixed-size face normals on three axes, fixed and axial exchange, invalid source and parent");
