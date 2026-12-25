"use strict";
const assert=require("node:assert/strict");
const {stageSpans,stageExtent,scaledStage}=require("../src/stage_scale");
const raw=new TextEncoder().encode('    BoundingBox 1 5 -1 11 0 30,\n    CoordType "uniform"\n');
const spans=stageSpans(raw.buffer);
assert.deepEqual(spans,[4,12,30]);
const g={specimen:"CS13-836",dims:[3,5,7]};
const meta={planes:7,pitches:{centres:[2,3,5],edges:[4/3,12/5,30/7],table:[2,3,15]}};
for(const [mode,lengths] of Object.entries({centres:[6,15,35],edges:[4,12,30],table:[6,15,105]})){
 const absolute=stageExtent(g,spans,meta,mode,"length");
 const shape=stageExtent(g,spans,meta,mode,"shape");
 assert(Math.abs(shape.reduce((a,b)=>a*b)-1)<1e-12);
 for(let j=0;j<3;j++){
   assert(Math.abs(absolute[j]*1000-lengths[j])<1e-12);
   assert(Math.abs(shape[j]/shape[0]-lengths[j]/lengths[0])<1e-12);
 }
 const point=[.25,.75,.5],input={a:{centre:point,points:new Float32Array(point),count:1}};
 const result=scaledStage(input,absolute,"a").a;
 assert.deepEqual([...result.points],result.centre);
 assert.deepEqual([...input.a.points],point);
}
for(const invalid of [null,[1,2],[0,12,30],[NaN,12,30],[5,12,30]])
 assert.throws(()=>stageExtent(g,invalid,meta,'centres','shape'));
assert.deepEqual(stageExtent(g,null,null,"cube","shape"),[1,1,1]);
console.log("PASS header conventions, axis proportions, marker and cloud correspondence, invalid spacing");
const {stageVolume}=require("../src/stage_scale");
// Synthetic grid, pitches and count (the atlas's own label count and Table S1 depth are not
// redistributed); the volume is count times the cell volume, in cubic millimetres.
const grid={specimen:"CS23-9226",dims:[600,700,200],entries:{55:{name:"Liver"}}};
const extent=[25,25,100].map((x,i)=>x*grid.dims[i]/1000);
const measure=(changes={},name="Liver",count=2000000,model="table",unit="length")=>
 stageVolume({...grid,...changes},name,count,extent,model,unit);
const actual=measure();
assert(Math.abs(actual.volume-2000000*25*25*100/1e9)<1e-10);
assert(Math.abs(actual.benchmark.ratio-actual.volume/77.40)<1e-12);
assert.equal(measure({specimen:"CS18-6524"}).benchmark,null);
assert.equal(measure({entries:{55:{name:"Other"}}}).benchmark,null);
assert.equal(measure({},"Stomach").benchmark,null);
assert.equal(measure({},"Liver",1,"cube"),null);
assert.equal(measure({},"Liver",1,"edges","shape"),null);
for(const count of [0,-1,1.5,NaN,1e12])assert.throws(()=>measure({},"Liver",count));
console.log("PASS original label volume, benchmark scope, dimensionless suppression, invalid counts");
const {liverProportion}=require("../src/stage_scale");
const {atlasVolumeRows}=require("../src/palette_evidence");
const proportions=liverProportion(grid,"Liver",atlasVolumeRows);
// Workbook cells T36 (liver) and D36 (total), from the locally built data/derived/thesis_volumes.js.
const {cells}=require("../src/derived").loadDerived("thesis_volumes.js");
assert.equal(proportions.atlas,cells.T36/cells.D36);
assert.equal(proportions.kyoto,77.4/1458.4);
assert.equal(proportions.relative,(cells.T36/cells.D36)/(77.4/1458.4));
assert.equal(liverProportion(grid,"Stomach",atlasVolumeRows),null);
assert.equal(liverProportion({...grid,specimen:"CS18-6524"},"Liver",atlasVolumeRows),null);
assert.equal(liverProportion({...grid,entries:{}},"Liver",atlasVolumeRows),null);
for(const rows of [[],atlasVolumeRows.concat(atlasVolumeRows),[["T","Liver",0,Infinity]],
 [["T","Liver",0,0]],[["T","Liver",0,3e12]],[["S","Liver",0,1]]])
 assert.equal(liverProportion(grid,"Liver",rows),null);
console.log("PASS liver proportions, wrong targets, missing, duplicate and invalid observations");
