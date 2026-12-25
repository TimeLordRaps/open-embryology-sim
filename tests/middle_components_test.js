"use strict";
const assert=require("node:assert/strict");
const {middleComponents}=require("../src/middle_components");
const {indexSections}=require("../src/middle_index");
const {compartmentGrid,networkTrial}=require("../src/oxygen_network");
function check(values,dims){
 const entries={},totals={};
 for(const id of values)if(id){entries[id]={axis:id%3};totals[id]=(totals[id]||0)+1}
 const {result}=indexSections(values,dims,entries,(data,area,d,visit)=>{
   for(let z=0;z<d;z++)visit(data.subarray(z*area,(z+1)*area),z);
 });
 const graph=middleComponents(result,dims);
 const {grid,...reference}=compartmentGrid(values,dims,totals,[]);
 const order=graph.seeds.map(([x,y,z])=>grid[x+dims[0]*(y+dims[1]*z)]-1);
 assert.equal(new Set(order).size,reference.labels.length);
 assert.equal(order.length,reference.labels.length);
 for(const [i,k] of order.entries()){
   assert.equal(graph.labels[i],reference.labels[k]);
   assert.equal(graph.counts[i],reference.counts[k]);
 }
 const edges=graph.edges.map(({i,j,faces})=>({i:Math.min(order[i],order[j]),j:Math.max(order[i],order[j]),faces}));
 assert.deepEqual(edges.sort((a,b)=>a.i-b.i||a.j-b.j),reference.edges);
 // Face totals alone could hide duplicated or misplaced representatives.
 const seen=new Set();
 const strides=[1,dims[0],dims[0]*dims[1]];
 for(const [k,edge] of graph.edges.entries()){
   const locations=graph.locations[k];
   assert.equal(locations[0],3*edge.position+edge.axis);
   const totals=[0,0,0];
   for(const address of locations){
     assert(!seen.has(address));
     seen.add(address);
     const axis=address%3,p=Math.floor(address/3),stride=strides[axis];
     assert(Math.floor(p/stride)%dims[axis]>0);
     assert.deepEqual([grid[p]-1,grid[p-stride]-1].sort(),[order[edge.i],order[edge.j]].sort());
     totals[axis]++;
   }
   assert.deepEqual(totals,edge.faces);
 }
 return graph;
}
const split=check(Uint8Array.of(1,2,0,2,3),[5,1,1]);
const params={a:1,b:0,ka:0,kb:0,speed:1,seconds:5};
function reaches(graph){
 return networkTrial(graph,[1,1,1],1,params).fine.nodes.find(n=>n.label===3).remaining;
}
assert.equal(reaches(split),0);
assert(reaches(check(Uint8Array.of(1,2,2,2,3),[5,1,1]))>0);
let seed=6524;
for(const dims of [[1,9,5],[6,1,7],[8,6,1],[8,7,5]])for(let i=0;i<30;i++){
 const grid=Uint8Array.from({length:dims.reduce((a,b)=>a*b)},()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)>>>28)%5);
 check(grid,dims);
}
console.log("PASS 120 dense graph comparisons, sealed gap and connected bridge");
