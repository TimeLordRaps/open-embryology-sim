"use strict";
const assert=require("node:assert/strict");
const {pieceGraph}=require("../src/stage_piece_graph"),{bandPieces}=require("../src/stage_components");
const {indexSections}=require("../src/middle_index"),{checkPartition}=require("../src/stage_refine");
const dims=[5,3,25],entries={1:{axis:2,name:"A"},2:{axis:2,name:"B"}};
const cells=Uint8Array.from({length:375},(_,i)=>i%5<2?1:2);
const {result}=indexSections(null,dims,entries,(_,n,d,fn)=>{
 for(let z=0;z<d;z++)fn(cells.subarray(z*n,(z+1)*n),z);
});
const labels={A:{count:150},B:{count:225}},faces={1:{2:[75,0,0]}};
for(const n of [3,6,12]){
 const g=pieceGraph(result,dims,bandPieces,n);
 const check=()=>checkPartition(g,{entries},labels,faces,n);
 assert(check());
 assert.equal(g.nodes.length,2*n);
 assert.equal(g.links.length,3*n-2);
 for(let b=0;b<n;b++){
   const depth=Math.ceil(25*(b+1)/n)-Math.ceil(25*b/n);
   assert.equal(g.nodes[b].count,6*depth);
   assert.equal(g.nodes[n+b].count,9*depth);
 }
 for(const code of [1,2])g.pieces[code].sampleIds.forEach((id,i)=>{
   const z=Math.floor(i/(code===1?6:9));
   assert.equal(g.nodes[id].band,Math.floor(n*z/25));
 });
 g.nodes[0].count++;
 assert.throws(check,/Volume/);
 g.nodes[0].count--;
 g.links.find(([i,j])=>g.nodes[i].code!==g.nodes[j].code)[2][0]++;
 assert.throws(check,/Contact/);
}
console.log("PASS uneven depth, nested cuts, sample assignment, volume and contact corruption");
