"use strict";
const assert=require("node:assert/strict");
const {axialNetwork}=require("../src/stage_distance");
const {pieceEvolution}=require("../src/stage_evolution");
const {pieceGraph,pieceNetwork}=require("../src/stage_piece_graph");
const {indexSections}=require("../src/middle_index");
const {bandPieces}=require("../src/stage_components");
const {faceArea}=require("../src/stage_faces");
// Reflecting unit column, initial concentration one on the first third.
// Integrate the cosine expansion over each compartment analytically.
const dims=[1,1,96],entries={1:{name:"A",axis:2}};
const {result}=indexSections(null,dims,entries,(_,n,d,visit)=>{
 for(let i=0;i<d;i++)visit([1],i);
});
let prev;
for(const n of [3,6,12,24,48]){
 const graph=pieceGraph(result,dims,bandPieces,n);
 const base={keys:["A"],clouds:[Array(96).fill(null)]};
 const net=axialNetwork(pieceNetwork(graph,{entries,dims},[1,1,1],base,"A",faceArea),graph.nodes,dims,[1,1,1]);
 net.source=graph.nodes.flatMap((p,i)=>p.band<n/3?[i]:[]);
 const t=.3,D=.1;
 const s=pieceEvolution(net,t,0,D);
 assert.equal(s.mode,"series");
 const errors=graph.nodes.map(({band:j},i)=>{
   let exact=1/3;
   for(let k=1;k<80;k++){
     const w=Math.PI*k;
     exact+=2*n*Math.sin(w/3)*(Math.sin(w*(j+1)/n)-Math.sin(w*j/n))*Math.exp(-D*t*w*w)/(w*w);
   }
   return Math.abs(s.concentration[i]-exact);
 });
 const err=Math.max(...errors);
 console.log(n,err);
 if(prev)assert(err<prev*.6);
 prev=err;
}
const net={codes:[1,1,2],edges:[[0,1,2],[1,2,3]]};
const nodes=[{band:0,count:2,sumDepth:2},{band:1,count:1,sumDepth:2.5},{}];
const adjusted=axialNetwork(net,nodes,[1,1,3],[2,2,2]);
assert.equal(adjusted.edges[0][2],4);
assert.equal(adjusted.edges[1][2],3);
assert.equal(net.edges[0][2],2);
assert.throws(()=>axialNetwork(net,[nodes[0],nodes[0],{}],[1,1,3],[1,1,1]));
