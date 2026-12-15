"use strict";
const assert=require("node:assert/strict");
const {contactPaths}=require("../src/adjacency");
const search=(data,dims,ids)=>contactPaths(Uint8Array.from(data),dims,ids);
const r=search([1,2,2,3,0,0,0,0],[2,2,2],[1,2,3,4]);
assert.deepEqual(r[1],{target:3,status:"CONNECTED",steps:2,path:[0,1,3]});
assert.equal(r[2].status,"UNKNOWN");
assert.equal(search([0,1,2,0],[2,2,1],[1,2])[0].status,"NO_PATH");
assert.equal(search([1,2,0,2,3],[5,1,1],[1,2,3])[1].status,"NO_PATH");
assert.equal(search([1,4,3],[1,1,3],[1,3])[0].status,"NO_PATH");
assert.deepEqual(search([1,4,3],[1,1,3],[1,4,3])[1].path,[0,1,2]);
assert.deepEqual(search([1,4,3,1],[4,1,1],[1,4,3])[1].path,[3,2]);
assert.throws(()=>search([1,2],[2,1,1],[1,1]),RangeError);
console.log("PASS restricted paths, missing labels, disconnected fragments, row edges and multiple sources");

const ordered=values=>contactPaths(Uint8Array.from(values),[values.length,1,1],[1,2,3,4],true).at(-1);
assert.equal(ordered([1,2,3,2,3,4]).status,"NO_PATH");
assert.equal(ordered([1,2,4,3]).status,"NO_PATH");
assert.equal(ordered([1,2,4]).status,"UNKNOWN");
assert.equal(ordered([1,2,2,3,3,4]).steps,5);
assert.deepEqual(ordered([4,3,2,1]).path,[3,2,1,0]);
console.log("PASS ordered traversal, skips, absent intermediates, reversals and reverse array order");

const {routeGeometry}=require("../src/adjacency");
const scale={centres:[2,3,5],edges:[1,1,1],publishedDepth:[2,3,7]};
const grid=new Uint8Array(50);
for(const i of [6,7,8,11,12,13,16,17,18,24,37])grid[i]=1;
const measured=routeGeometry(grid,[5,5,2],[12,37],scale);
assert.deepEqual(measured.steps,[0,0,1]);
assert.deepEqual(measured.assumptions.centres.areasSquareMicrometres,[[6,54,126]]);
assert.equal(measured.assumptions.publishedDepth.lengthMicrometres,7);
assert.equal(measured.sections[0].cropped,false);
assert.equal(routeGeometry(grid,[5,5,2],[24],scale).sections[0].cropped,true);
assert.equal(routeGeometry(grid,[5,5,2],[],scale),null);
assert.throws(()=>routeGeometry(grid,[5,5,2],[4,5],scale),RangeError);
assert.throws(()=>routeGeometry(grid,[5,5,2],[12],{...scale,edges:[1,0,1]}),RangeError);
console.log("PASS anisotropic path, slice isolation, erosion, dilation, clipping and invalid inputs");

const {normalSection}=require("../src/adjacency");
const block=new Uint8Array(11**3);
for(let i=0;i<block.length;i++){
 const x=i%11,y=Math.floor(i/11)%11;
 if(x>=4&&x<=6&&y>=3&&y<=7)block[i]=2;
}
const section=normalSection(block,[11,11,11],[1,1,3],[4,5,5],[4,5,2],[4,5,8]);
assert.deepEqual(section.fine.centroidGrid,[5,5,5]);
assert.equal(section.fine.areaSquareMicrometres,15);
assert.equal(section.areaChangePercent,0);
assert.equal(normalSection(block,[11,11,11],[1,1,3],[5,5,5],[5,5,5],[5,5,5]),null);
const cut=normalSection(block,[11,11,11],[1,1,3],[5,5,5],[3,5,5],[7,5,5]);
assert.equal(cut.fine.clipped,true);
assert.equal(cut.fine.areaSquareMicrometres,null);
assert.equal(cut.fine.centroidGrid,null);
console.log("PASS rectangular tube, off-centre probe, degenerate chord and clipped section");
const {insideLabel}=require("../src/adjacency");
const tubeScale={centres:[1,1,3],edges:[1,1,3],publishedDepth:[1,1,3]};
const tubePath=Array.from({length:11},(_,i)=>4+11*(5+11*i));
const trace=routeGeometry(block,[11,11,11],tubePath,tubeScale).sections[0].trace;
assert.equal(trace.gaps,0);
assert.equal(trace.lengthMicrometres,30);
assert.deepEqual(trace.nodes.map(n=>n.cell),tubePath.map((_,i)=>[5,5,i]));
const barrier=Uint8Array.of(2,0,2,2);
for(const [a,b] of [[[0,0,0],[1,0.999,0]],[[1,0.999,0],[0,0,0]]])
 assert.equal(insideLabel(barrier,[2,2,1],2,a,b),false);
assert.equal(insideLabel(barrier,[2,2,1],2,[0,0,0],[1,1,0]),true);
console.log("PASS trace and short label excursions");
const concave=block.map((_,i)=>{
 const x=i%11,y=Math.floor(i/11)%11;
 return x>=4&&x<=8&&y>=2&&y<=8&&(x===4||x===8||y===8)?2:0;
});
const interrupted=routeGeometry(concave,[11,11,11],tubePath,tubeScale).sections[0].trace;
assert.equal(interrupted.rejected.outside,11);
assert.equal(interrupted.gaps,10);
assert.equal(interrupted.crossings,0);
assert.equal(interrupted.lengthMicrometres,null);
const bounded=routeGeometry(block.map(()=>2),[11,11,11],tubePath,tubeScale).sections[0].trace;
assert.equal(bounded.rejected.boundary,11);
assert.equal(bounded.rejected.frame,0);
const wide=normalSection(new Uint8Array(101*101).fill(2),[101,101,1],[1,1,1],[50,50,0],[50,50,-1],[50,50,1]);
assert.equal(wide.fine.frame,true);
assert.equal(wide.fine.boundary,false);
console.log("PASS concave centroid rejection, grid boundary and frame attribution");
const broad=new Uint8Array(111*7*5);
for(let i=0;i<broad.length;i++){
 const x=i%111,y=Math.floor(i/111)%7;
 if(x>=5&&x<=105&&y>=2&&y<=4)broad[i]=2;
}
const broadPath=Array.from({length:5},(_,z)=>55+111*(3+7*z));
const retry=routeGeometry(broad,[111,7,5],broadPath,tubeScale).sections[0].trace;
assert.equal(retry.retried,5);
assert.equal(retry.recovered,5);
assert.equal(retry.lengthMicrometres,12);
assert.equal(bounded.retried,0);
assert.equal(interrupted.retried,0);
console.log("PASS bounded frame retry and exclusion of grid and concavity failures");
const {gapReview}=require("../src/adjacency");
const anchors=[null,[0,0,0],null,[2,0,0],null].map((cell,step)=>({step,cell,linked:false}));
const bent=gapReview(Uint8Array.of(2,0,2,2,2,2),[3,2,1],2,anchors);
assert.equal(bent.unanchored,2);
assert.deepEqual(bent.spans,[{from:1,to:3,checks:["absent in box","connected","connected"],patches:[[null,null,null],[null,null,null]]}]);
const islands=gapReview(Uint8Array.of(2,0,2,0,2,0),[3,2,1],2,anchors);
assert.deepEqual(islands.spans[0].checks,Array(3).fill("absent in box"));
assert.equal(interrupted.review.unanchored,10);
assert.deepEqual(interrupted.review.spans,[]);
assert.deepEqual(trace.review.spans,[]);
const distant=[{step:0,cell:[0,0,0]},{step:1,cell:[99,99,99]}];
assert.deepEqual(gapReview(new Uint8Array(1000000).fill(2),[100,100,100],2,distant).spans[0].checks,Array(3).fill("budget"));
console.log("PASS bent routes, diagonal islands, missing endpoints and bounded search");
const {shellPatches}=require("../src/adjacency");
const tree=new Uint8Array(13**3),middle=[6,6,6];
const patchCount=r=>shellPatches(tree,[13,13,13],2,middle,r);
const markTree=(x,y,z)=>tree[x+13*(y+13*z)]=2;
assert.equal(patchCount(6),null);
markTree(6,6,6);
assert.equal(patchCount(6),0);
for(let i=0;i<13;i++)markTree(i,6,6);
markTree(6,0,6); // isolated surface component
assert.equal(patchCount(6),2);
for(let i=0;i<6;i++)markTree(6,i,6);
assert.equal(patchCount(6),3);
assert.equal(patchCount(7),null);
for(let i=0;i<=6;i++){markTree(i,0,6);markTree(0,i,6)}
assert.equal(patchCount(6),2);
assert.equal(patchCount(4),3);
console.log("PASS shell reachability, branch, clipping and scale-dependent merging");
const line=Array.from({length:8},(_,step)=>({step,cell:[step,0,0],linked:step>0&&step!==3&&step!==5}));
const matched=gapReview(new Uint8Array(8).fill(2),[8,1,1],2,line);
assert.deepEqual(matched.controls.map(c=>[c.from,c.to]),[[0,1],[6,7]]);
assert.deepEqual(bent.controls,[]);
console.log("PASS control exclusion, assignment and unavailable controls");
const {clearanceRoute}=require("../src/adjacency");
const seed=Array.from({length:11},(_,z)=>[4,5,z]);
const fitted=clearanceRoute(block,[11,11,11],2,seed,[1,1,3]);
assert.deepEqual(fitted.cells[0],seed[0]);
assert.deepEqual(fitted.cells.at(-1),seed.at(-1));
assert.deepEqual(fitted.cells[5],[5,5,5]);
assert.ok(fitted.after.meanClearanceMicrometres>fitted.before.meanClearanceMicrometres);
assert.ok(fitted.after.objective<fitted.before.objective);
assert.deepEqual(fitted,clearanceRoute(block,[11,11,11],2,seed,[1,1,3]));
assert.equal(clearanceRoute(block,[11,11,11],2,[seed[0],seed[0]],[1,1,3]),null);
assert.equal(interrupted.lengthMicrometres,null);
assert.equal(interrupted.candidate.anatomicalCenterline,"UNKNOWN");
console.log("PASS constrained off-axis route, repeated seed and preserved centroid gaps");
const {compareRoutes}=require("../src/adjacency");
assert.equal(compareRoutes(block,[11,11,11],2,seed,[1,1,3]).selectedWeight,null);
function curvedReference(branch){
 const dims=[21,15,33],volume=new Uint8Array(21*15*33),walk=[];
 const axis=z=>10+3*Math.sin((z-2)*Math.PI/14);
 for(let z=0;z<33;z++)for(let y=0;y<15;y++)for(let x=0;x<21;x++){
   if(Math.hypot(x-axis(z),y-7)<=2.5||(branch&&x>=10&&Math.hypot(y-7,z-16)<=2.5))
     volume[x+21*(y+15*z)]=2;
 }
 for(let z=2;z<=30;z++){
   const x=Math.round(axis(z))+1;
   if(walk.length&&walk.at(-1)[0]!==x)walk.push([walk.at(-1)[0],7,z]);
   walk.push([x,7,z]);
 }
 const evaluation=compareRoutes(volume,dims,2,walk,[1,1,1]);
 const error=cells=>cells.reduce((s,[x,y,z])=>s+Math.hypot(x-axis(z),y-7),0)/cells.length;
 const selected=evaluation.trials.find(t=>t.weight===evaluation.selectedWeight);
 console.log("curve",branch,error(walk),evaluation.selectedWeight,evaluation.trials.map(t=>[error(t.cells),t.rejections]));
 assert.ok(selected);
 assert.ok(error(selected.cells)<error(walk));
 assert.ok(selected.after.turnPenalty<=selected.before.turnPenalty+1e-9);
 assert.ok(selected.after.peakTurn<=selected.before.peakTurn+1e-9);
}
curvedReference(false);
curvedReference(true);
