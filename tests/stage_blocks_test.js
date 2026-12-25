"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const {bandPieces}=require("../src/stage_components"),{pieceGraph,pieceNetwork}=require("../src/stage_piece_graph");
const {indexSections}=require("../src/middle_index"),{faceArea}=require("../src/stage_faces");
const {pieceEvolution}=require("../src/stage_evolution"),{axialNetwork}=require("../src/stage_distance");
const {checkPartition}=require("../src/stage_refine");
const ctx=vm.createContext({pieceGraph,bandPieces});
vm.runInContext(fs.readFileSync("src/stage_blocks.js","utf8"),ctx);
const dims=[7,8,10],entries={1:{axis:2,name:"A"}};
const {result}=indexSections(null,dims,entries,(_,n,d,visit)=>{
 for(let z=0;z<d;z++)visit(new Uint8Array(n).fill(1),z);
});
const g=ctx.blockGraph(result,dims);
assert.equal(g.nodes.length,27);
assert.equal(g.links.length,54);
assert(checkPartition(g,{entries},{A:{count:560}},{1:{}},27));
const sums=g.nodes.map(()=>[0,0,0]);
for(let p=0;p<560;p++){
 const point=[p%7,Math.floor(p/7)%8,Math.floor(p/56)];
 const id=g.pieces[1].sampleIds[p];
 assert.deepEqual(g.nodes[id].block,point.map((x,k)=>Math.floor(3*x/dims[k])));
 point.forEach((x,k)=>sums[id][k]+=x+.5);
}
g.nodes.forEach((node,i)=>assert.deepEqual(node.sum,sums[i]));
const extent=[1,2,.5];
const net=pieceNetwork(g,{dims,entries},extent,{keys:["A"],clouds:[Array(560).fill(null)]},"A",faceArea);
const diff=axialNetwork(net,g.nodes,dims,extent);
for(let k=0;k<3;k++){
 const cuts=[0,Math.ceil(dims[k]/3),Math.ceil(2*dims[k]/3),dims[k]];
 const width=cuts.slice(1).map((p,i)=>(p-cuts[i])/dims[k]*extent[k]);
 const edges=[0,1].map(i=>[i,i+1,2/(width[i]+width[i+1])]);
 const ref=pieceEvolution({volumes:width,codes:[1,1,1],edges,source:[0]},.3,0,.1);
 diff.source=g.nodes.flatMap((n,i)=>n.block[k]===0?[i]:[]);
 const s=pieceEvolution(diff,.3,0,.1);
 g.nodes.forEach((n,i)=>assert(Math.abs(s.concentration[i]-ref.concentration[n.block[k]])<1e-12));
}
g.links[0][2].fill(1);
assert.throws(()=>checkPartition(g,{entries},{A:{count:560}},{1:{}},27));
console.log("PASS 27 blocks, 54 contacts, all cell assignments, centre sums, three axis reductions, invalid contact");

const uneven=[13,14,15];
const fixture=indexSections(null,uneven,{1:{axis:2,name:"A"},2:{axis:2,name:"B"}},(_,n,d,visit)=>{
 for(let z=0;z<d;z++){
   const layer=new Uint8Array(n);
   for(let p=0;p<n;p++)layer[p]=(p%13===1||p%13===8)?2:1;
   visit(layer,z);
 }
});
const grids=[3,6,12].map(side=>ctx.blockGraph(fixture.result,uneven,side));
for(let level=1;level<3;level++){
 const a=grids[level-1],b=grids[level],parents=ctx.nestedParents(a,b);
 for(const code of [1,2]){
   b.pieces[code].sampleIds.forEach((id,k)=>assert.equal(parents[id],a.pieces[code].sampleIds[k]));
 }
 const bad=structuredClone(b);
 bad.nodes[0].count++;
 assert.throws(()=>ctx.nestedParents(a,bad),/volume/);
 const broken=structuredClone(a);
 broken.links[0][2][0]++;
 assert.throws(()=>ctx.nestedParents(broken,b),/face/);
}
assert.throws(()=>ctx.nestedParents(grids[0],grids[2]),/Unmatched/);
const delta=ctx.spatialDifference([1,3],[0,0],[0,1],[1]);
assert.equal(delta.weighted,.5);
assert.equal(delta.peak,1);
assert.throws(()=>ctx.spatialDifference([1],[1],[0],[0]),/projection/);
console.log("PASS nested 13 by 14 by 15 memberships, disconnected parents, volume and face failure cases, weighted projection");
const pureShift=ctx.spatialDifference([1,3],[0,0],[.5,.5],[0]);
assert.equal(pureShift.shift,.5);
assert.equal(pureShift.spread,0);
const pureSpread=ctx.spatialDifference([1,1],[0,0],[0,1],[.5]);
assert.equal(pureSpread.shift,0);
assert.equal(pureSpread.spread,.5);
assert.equal(delta.shift,.25);
assert.equal(delta.spread,Math.sqrt(3/16));
const mixed=ctx.spatialDifference([1,2,1],[0,1,0],[0,.5,1],[.5,0]);
assert.equal(mixed.shift,Math.sqrt(.125));
assert.equal(mixed.spread,Math.sqrt(.125));
assert.throws(()=>ctx.spatialDifference([1],[0],[0],[1,0]),/coverage/);
assert.throws(()=>ctx.spatialDifference([Infinity],[0],[1],[0]),/projection/);
assert.throws(()=>ctx.spatialDifference([1],[0],[],[0]),/size/);
console.log("PASS weighted mean shift and within-parent spread, invalid coverage, weights and lengths");
const contactNet={codes:[1,2,2,1,3],volumes:[1,2,6,1,10],source:[0,3],
 edges:[[1,0,1],[3,1,1],[2,1,1],[0,3,1]]};
const mapping=[0,1,1,0,2];
const labels=ctx.spatialLabels(contactNet,mapping,[0,1,.5,0,0],[0,0,0]);
assert.equal(labels[0].code,2);
assert.equal(labels[0].volume,.4);
assert.equal(labels[0].share,1);
assert.equal(labels[0].magnitude,Math.sqrt(3.5/8));
assert.equal(labels[0].contactVolume,.25);
assert.equal(labels[0].contactShare,2/3.5);
assert.equal(labels[1].source,true);
assert.equal(labels[2].contactShare,null);
const unchanged=ctx.spatialLabels(contactNet,mapping,[1,0,0,1,0],[1,0,0]);
assert(unchanged.every(row=>row.share===null&&row.contactShare===null&&row.magnitude===0));
assert.throws(()=>ctx.spatialLabels(contactNet,mapping,[1,0,0,1,0],[1]),/contribution/);
console.log("PASS tissue volumes, repeated source contacts, disconnected pieces, zero denominators");
