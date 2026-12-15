"use strict";
const assert=require("node:assert/strict");
const {predictProjections,scoreProjections,tissueProjections}=require("../src/stage_projection");
const {radialProfile}=require("../src/stage_radial");
const fixture=(x,y)=>({
 tissue:{centre:[0,0,0],points:[x,y,0,-x,-y,0]},
 east:{centre:[3,0,0]},north:{centre:[0,3,0]}
});
const a=fixture(1,0),b=fixture(0,1);
assert.deepEqual(radialProfile(a.tissue),radialProfile(b.tissue));
const p=predictProjections(a,a,"tissue");
assert.equal(scoreProjections(p,a,"tissue").trendError,0);
assert.equal(scoreProjections(p,b,"tissue").trendError,1);
const rotated={tissue:{centre:[1,2,3],points:[1,6,3,1,-2,3]},east:{centre:[1,14,3]},north:{centre:[-11,2,3]}};
assert.deepEqual(predictProjections(rotated,rotated,"tissue"),p);
const asymmetric={...a,tissue:{centre:[0,0,0],points:[-1,0,0,-1,0,0,2,0,0]}};
const [forward,reverse]=tissueProjections({...asymmetric,west:{centre:[-1,0,0]}},"tissue",["east","west"]);
assert(forward[100]<0&&reverse[100]>0);
const crossed=predictProjections(a,b,"tissue");
assert(crossed.trend[0].every(v=>v===0));
const snapshot=JSON.stringify(crossed);
scoreProjections(crossed,rotated,"tissue");
assert.equal(JSON.stringify(crossed),snapshot);
assert.throws(()=>scoreProjections(p,{...a,north:{centre:[0,0,0]}},"tissue"));
assert.throws(()=>predictProjections(a,{tissue:b.tissue},"tissue"));
assert.throws(()=>predictProjections(a,fixture(0,0),"tissue"));
console.log("PASS same radii distinct axes, rigid motion and scale, signed asymmetry, pooled ranks, missing and degenerate geometry");
const pooledScore=scoreProjections(crossed,a,"tissue");
assert.equal(pooledScore.pooledError,0.5);
assert.equal(scoreProjections(crossed,b,"tissue").pooledError,0.5);
assert.equal(scoreProjections(crossed,b,"tissue").baselineError,0);
assert.deepEqual(crossed.pooled,predictProjections(b,a,"tissue").pooled);
assert(crossed.pooled.every(row=>row.every((v,j)=>!j||v>=row[j-1])));
console.log("PASS two-stage mean symmetry, ordered ranks and counterexample favoring persistence");
const {signedOffsets,slabIndices}=require("../src/stage_projection");
const [east,north]=signedOffsets(a,"tissue",["east","north"]);
assert.deepEqual(east,[1,-1]);
assert.deepEqual(north,[0,0]);
assert.deepEqual(signedOffsets(rotated,"tissue",["east","north"]),[east,north]);
assert.deepEqual(slabIndices(east,1,0.1),[0]);
assert.deepEqual(slabIndices(east,-1,0.1),[1]);
assert.deepEqual(slabIndices(north,0,0.1),[0,1]);
assert.deepEqual(slabIndices(east,0,0.1),[]);
assert.deepEqual(slabIndices([-1,0,1],-0.5,1),[0]);
assert.deepEqual(slabIndices([-1,0,1],0.5,1),[1]);
assert.throws(()=>slabIndices(east,NaN,1));
assert.throws(()=>slabIndices(east,0,0));
assert.throws(()=>slabIndices([Infinity],0,1));
console.log("PASS section membership, orientation, half-open boundaries, empty and invalid sections");
const {fullSlab}=require("../src/stage_projection");
const dims=[8,3,2],extent=[8,6,1];
const runs={used:8,blocks:[Uint32Array.of(1,6,8,2,25,5,40,8)]};
const points=[];
for(let j=0;j<runs.used;j+=2){
 const [start,n]=runs.blocks[0].slice(j,j+2);
 for(let k=start;k<start+n;k++)points.push(k%8+.5,(Math.floor(k/8)%3+.5)*2,(Math.floor(k/24)+.5)/2);
}
const target={points,centre:[4,3,.5],count:points.length/3};
for(const centre of [[1,3,.5],[7,3,.5],[4,1,.5],[4,3,.9],[6,5,.2],[2,1,.8]]){
 const [values]=signedOffsets({target,other:{centre}},"target",["other"]);
 for(const pos of [-2,-1,-.1,0,.4,1,2]){
   for(const width of [.05,.5,1,4]){
     assert.equal(fullSlab(runs,dims,extent,target,centre,pos,width),slabIndices(values,pos,width).length);
   }
 }
}
const pair={centre:[1,.5,.5],points:[.5,.5,.5,1.5,.5,.5],count:2};
const row={used:2,blocks:[[0,2]]};
assert.equal(fullSlab(row,[2,1,1],[2,1,1],pair,[2,.5,.5],0,2),1);
assert.throws(()=>fullSlab(row,[2,1,1],[2,1,1],pair,pair.centre,0,2));
assert.throws(()=>fullSlab({...row,blocks:[[1,2]]},[2,1,1],[2,1,1],pair,[2,.5,.5],0,2));
assert.throws(()=>fullSlab(row,[2,1,1],[2,1,1],{...pair,count:3},[2,.5,.5],0,2));
console.log("PASS full section counts against exhaustive enumeration, reversed and constant runs, invalid inputs");
const {measureSection}=require("../src/stage_projection");
const cube={centre:[.5,.5,.5],points:[.25,.5,.5,.75,.5,.5],count:2};
const split={used:4,blocks:[[0,1,1,1]]};
for(const record of [row,split]){
 const area=(direction,position=0)=>measureSection(record,[2,1,1],[1,1,1],cube,
   direction.map(x=>x+.5),position,.1).area;
 for(const sign of [-1,1]){
   assert.equal(area([sign,0,0]),1);
   assert.equal(area([0,sign,0]),1);
   assert.equal(area([0,0,sign]),1);
   assert.equal(area([0,0,sign],3),0);
   assert(Math.abs(area([1,sign,0])-Math.SQRT2)<1e-12);
   assert(Math.abs(area([1,sign,1])-3*Math.sqrt(3)/4)<1e-12);
   assert(Math.abs(area([1,sign,1],1/Math.sqrt(3))-Math.sqrt(3)*11/16)<1e-12);
 }
 assert.equal(area([1,0,0],2),0);
 assert.equal(area([1,0,0],-2),1);
}
assert.equal(measureSection(row,[2,1,1],[2,3,4],pair,[2,.5,.5],0,.1).area,12);
console.log("PASS central and offset oblique planes, split runs, coincident faces, anisotropic area");
for(const record of [row,split]){
 for(const vector of [[1,0,0],[0,1,0],[0,0,-1],[1,1,1],[.3,-.7,1],[-1,.6,.1],[.01,1,-.4]]){
   for(const pos of [-3,-2,-1.1,0,.5,2,3]){
     let polygonArea=0;
     const measured=measureSection(record,[2,1,1],[1,1,1],cube,vector.map(x=>x+.5),pos,.1,poly=>{
       for(let k=0;k<poly.length;k++){
         const [x,y]=poly[k],[u,v]=poly[(k+1)%poly.length];
         polygonArea+=(x*v-y*u)/2;
       }
     });
     assert(Math.abs(Math.abs(polygonArea)-measured.area)<1e-12);
   }
 }
}
console.log("PASS face-on polygons match analytic sections including reversed, empty and boundary cuts");
const {sectionOrientation,sectionGuides}=require("../src/stage_cut");
const frame=sectionOrientation([0,0,1],[0,4,3]);
assert.equal(frame.score,.8);
assert.deepEqual(frame.u,[1,0,0]);
assert.deepEqual(frame.v,[0,1,0]);
assert.equal(sectionOrientation([1,0,0],[1,.01,0]),null);
assert.equal(sectionOrientation([0,0,0],[0,1,0]),null);
const mk=(x,y)=>({t:{centre:[0,0,0]},axis:{centre:[0,0,1]},weak:{centre:[x,y,1]},steady:{centre:[1,0,1]}});
const three=[mk(2,1),mk(1,1),mk(0,.01)];
assert.deepEqual(sectionGuides(three,"t","axis").map(g=>g.key),["steady"]);
const rotate=([x,y,z])=>[z,x,y];
const normal=[.4,.7,-.8],up=[2,-1,.5];
const base=sectionOrientation(normal,up),turned=sectionOrientation(rotate(normal),rotate(up));
for(const key of ["u","v"])rotate(base[key]).forEach((x,j)=>assert(Math.abs(x-turned[key][j])<1e-14));
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
assert(dot(up,base.v)>0&&Math.abs(dot(up,base.u))<1e-14);
assert(Math.abs(dot(normal,base.u))+Math.abs(dot(normal,base.v))<1e-14);
assert(Math.abs(dot(base.u,base.v))<1e-14);
console.log("PASS upward projection, common guide rejection, proper rotation and orthogonality");
const {sharedCutSpan}=require("../src/stage_cut");
assert.equal(sharedCutSpan([null,[-2,1,-3,2],[2,7,-1,1]]),14);
assert.equal(sharedCutSpan([null]),0);
assert.throws(()=>sharedCutSpan([[0,0,0,1]]));
assert.throws(()=>sharedCutSpan([[0,1,-Infinity,1]]));
console.log("PASS common section bounds, asymmetric origin, empty and invalid cuts");
const {compareCutMasks}=require("../src/stage_cut");
const bitmap=new Uint8ClampedArray(16);
const leftMask=[1,0,1,0],rightMask=[0,1,1,0];
assert.deepEqual(compareCutMasks(leftMask,rightMask,bitmap),{first:1,second:1,both:1,ratio:1/3});
assert.deepEqual([...bitmap],[73,216,210,255,255,164,89,255,241,246,255,255,0,0,0,0]);
assert.equal(compareCutMasks(leftMask,leftMask).ratio,1);
assert.equal(compareCutMasks([0,1],[1,0]).ratio,0);
assert.equal(compareCutMasks([1,0],[0,0]).ratio,null);
assert.equal(compareCutMasks([0],[0]).ratio,null);
assert.throws(()=>compareCutMasks([1,2],[1,0]));
assert.throws(()=>compareCutMasks([1],[1,0]));
console.log("PASS overlap counts, colour assignment, disjoint, identical and unresolved masks");
const {guideRotation}=require("../src/stage_cut");
const turn=guideRotation(base,sectionOrientation(normal,[.2,.7,.3]));
const alternative=sectionOrientation(normal,[.2,.7,.3]);
for(const xyz of [[1,2,3],[-.3,4,1],[0,0,0]]){
 const x=dot(base.u,xyz),y=dot(base.v,xyz);
 assert(Math.abs(turn[0]*x+turn[2]*y-dot(alternative.u,xyz))<1e-12);
 assert(Math.abs(turn[1]*x+turn[3]*y-dot(alternative.v,xyz))<1e-12);
}
assert.throws(()=>guideRotation(base,sectionOrientation([1,0,0],[0,1,0])));
assert.throws(()=>guideRotation(base,sectionOrientation(normal.map(x=>-x),up)));
console.log("PASS landmark rotation matches direct projection and rejects incompatible planes");
const {fitSectionGuides,checkSectionGuides}=require("../src/stage_cut");
const bearing=degrees=>{
 const t=degrees*Math.PI/180;
 return sectionOrientation([0,0,1],[Math.sin(t),Math.cos(t),0]);
};
const landmarks=angles=>angles.map((row,i)=>({key:String(i),frames:row.map(bearing)}));
const rigid=landmarks([[0,85,-150],[30,115,-120],[-90,-5,120],[130,215,-20]]);
assert(checkSectionGuides(rigid).every(r=>r.single<1e-11&&r.multi<1e-11));
assert.equal(checkSectionGuides(rigid.slice(0,2)),null);
assert.equal(fitSectionGuides(landmarks([[0,0,0],[0,180,0]])),null);
const noisy=landmarks([[0,60,0],[0,0,0],[0,0,0]]);
const fitAngles=fitSectionGuides(noisy);
const expectedAngle=Math.atan2(Math.sin(Math.PI/3),2+Math.cos(Math.PI/3));
assert(Math.abs(fitAngles.frames[1].v[0]-Math.sin(expectedAngle))<1e-12);
const scores=checkSectionGuides(noisy);
assert(Math.abs(scores[0].single-60)<1e-10);
assert(Math.abs(scores[0].multi-40)<1e-10);
assert(scores[1].multi<1e-10);
const stableFirst=checkSectionGuides([noisy[1],noisy[2],noisy[0]]);
assert(stableFirst[0].single<stableFirst[0].multi);
console.log("PASS common rotations, wraparound, opposing guides, held-out errors and single-guide counterexample");
const mirrorExample=landmarks([0,17,52,84,110].map(t=>[t,70-t,t-32]));
const prior=JSON.stringify(mirrorExample);
const mirrorScores=checkSectionGuides(mirrorExample);
assert.equal(JSON.stringify(mirrorExample),prior);
assert.deepEqual(mirrorScores.map(r=>r.reversed),[5,0,5]);
assert(mirrorScores.every(r=>r.optional<1e-10&&r.unresolved===0));
assert(mirrorScores[0].multi>10);
assert(checkSectionGuides(rigid).every(r=>r.optional<1e-10&&r.reversed===0));
assert(checkSectionGuides(noisy).every(r=>r.optional===null&&r.unresolved===3));
const partial=checkSectionGuides(landmarks([[0,0,0],[20,0,20],[40,40,40]]));
assert.deepEqual(partial.map(p=>p.unresolved),[1,0,1]);
assert.equal(partial[0].optional,null);
assert(partial[1].optional<1e-10);
console.log("PASS reflected, unreflected, ambiguous and partially unresolved fits without input mutation");
// Adjacent labels share the target plane even when the slab moves into its neighbour.
const leftRun={used:2,blocks:[[0,1]]},rightRun={used:2,blocks:[[1,1]]};
const anchor={centre:[.5,.5,.5],points:[.25,.5,.5,.75,.5,.5],count:1};
for(const [position,expected] of [[0,[1,0]],[2,[0,1]],[4,[0,1]],[7,[0,0]]]){
 const sections=[leftRun,rightRun].map(record=>measureSection(record,[2,1,1],[2,1,1],
   anchor,[1.5,.5,.5],position,.2,null,null,1));
 assert.deepEqual(sections.map(s=>s.area),expected);
}
assert.throws(()=>measureSection(rightRun,[2,1,1],[2,1,1],anchor,[1.5,.5,.5],0,.2,null,null,2));
console.log("PASS shared target plane, adjacent tissue, face ownership and per-label count check");
const {inspectSectionPoint}=require("../src/stage_cut");
const probe={
 section:{normal:[0,0,1],centre:[1,1,.5],plane:0,extent:[2,2,2],dims:[2,2,2]},
 tissues:[{runs:leftRun},{runs:rightRun}]
};
assert.deepEqual(inspectSectionPoint(probe,-.5,-.5),{grid:[0,0,0],hit:0});
assert.deepEqual(inspectSectionPoint(probe,0,-.5),{grid:[1,0,0],hit:1});
assert.deepEqual(inspectSectionPoint(probe,0,0),{grid:[1,1,0],hit:null});
assert.equal(inspectSectionPoint(probe,1,0),null);
assert.equal(inspectSectionPoint(probe,-1.01,0),null);
assert.throws(()=>inspectSectionPoint({...probe,tissues:[{runs:leftRun},{runs:leftRun}]},-.5,-.5));
probe.section.plane=1;
assert.deepEqual(inspectSectionPoint(probe,-.5,-.5),{grid:[0,0,1],hit:null});
probe.section.plane=0;
probe.section.frame=sectionOrientation([0,0,1],[1,0,0]);
assert.deepEqual(inspectSectionPoint(probe,.5,.5),{grid:[1,0,0],hit:1});
const oblique={normal:[.6,0,.8],centre:[4,3,2],plane:1,extent:[8,6,4],dims:[16,6,8]};
oblique.frame=sectionOrientation(oblique.normal,[0,1,0]);
assert.deepEqual(inspectSectionPoint({section:oblique,tissues:[]},1,.5),{grid:[10,3,4],hit:null});
console.log("PASS point lookup, grid-face ownership, blank, outside, conflicting codes, rotation and offset");
