"use strict";
const assert=require("node:assert/strict");
const {middleInterfaces,middleGradient,middleCrop,compareMiddleWindows}=require("../src/middle_gradient");
const {middleComponents}=require("../src/middle_components");
const {indexSections}=require("../src/middle_index");
const pitches={test:[2,3,5]};
const params={a:1,b:0,ka:0,kb:0,speed:1,seconds:1};
for(const axis of [0,1,2]){
 const shape=[1,1,1];shape[axis]=2;
 const pair=middleGradient({shape,values:[1,2]},1,pitches,params).cases.test;
 const expected=(1-Math.exp(-2/pitches.test[axis]))/2;
 assert(Math.abs(pair.field[1]-expected)<1e-12);
 assert.deepEqual(pair.field,pair.baseline);
}
const crop={shape:[7,1,1],values:[1,1,2,0,2,2,2]};
const c=middleGradient(crop,1,pitches,params).cases.test;
assert(c.field[0]>c.field[1]&&c.field[1]>c.field[2]);
assert.equal(c.baseline[0],c.baseline[1]);
assert.deepEqual(c.field.slice(3),[null,0,0,0]);
for(const off of [{speed:0},{seconds:0}]){
 const r=middleGradient(crop,1,pitches,{...params,...off}).cases.test;
 assert.deepEqual(r.field,[1,1,0,null,0,0,0]);
}
const dims=[13,12,11];
for(const axis of [0,1,2]){
 const values=Uint8Array.from({length:1716},(_,i)=>[i%13,Math.floor(i/13)%12,Math.floor(i/156)][axis]<8?1:2);
 const {result}=indexSections(values,dims,{1:{axis:0},2:{axis:2}},(v,a,d,f)=>{
   for(let z=0;z<d;z++)f(v.subarray(z*a,(z+1)*a),z);
 });
 const sample=middleCrop(result,dims,middleComponents(result,dims),1);
 assert.equal(sample.axis,axis);
 const faceGraph=middleComponents(result,dims);
 for(let face=1;face<=sample.interfaceFaces;face++){
   const chosen=middleCrop(result,dims,faceGraph,1,7,0,face);
   const [cx,cy,cz]=chosen.centre;
   assert.equal(chosen.contact.face,face);
   assert.equal(chosen.contact.position,cx+13*(cy+12*cz));
   assert.equal(chosen.centre[axis],8);
   assert.equal(chosen.axis,axis);
 }
 for(const invalid of [0,-1,1.5,NaN,sample.interfaceFaces+1])
   assert.throws(()=>middleCrop(result,dims,faceGraph,1,7,0,invalid),/Face outside/);
 const outer=middleCrop(result,dims,middleComponents(result,dims),1,11);
 const smallRun=middleGradient(sample,1,pitches,params);
 const bigRun=middleGradient(outer,1,pitches,params);
 const check=compareMiddleWindows(smallRun,bigRun);
 assert.equal(new Set(check.indices).size,343);
 assert(check.cases.test.maximum>=check.cases.test.contactMaximum);
 assert.deepEqual(compareMiddleWindows(smallRun,smallRun).cases.test,{maximum:0,contactMaximum:0,resolved:true});
 const bad={...outer,values:outer.values.slice()};
 bad.values[check.indices[0]]=99;
 assert.throws(()=>compareMiddleWindows(smallRun,{...bigRun,crop:bad}),/Changed tissue/);
 assert.throws(()=>compareMiddleWindows(smallRun,{...bigRun,crop:{...outer,origin:[20,0,0]}}),/Missing overlap/);
 assert.throws(()=>middleCrop(result,dims,middleComponents(result,dims),1,99),/Unsupported/);
 const [x,y,z]=sample.origin;
 for(let i=0;i<343;i++)assert.equal(sample.values[i],values[x+i%7+13*(y+Math.floor(i/7)%7)+156*(z+Math.floor(i/49))]);
}
// Separate runs of the same two labels must remain independently addressable.
{
 const dims=[22,1,1],values=new Uint8Array(22);
 values.set([1,2],1);values.set([1,2],11);values.set([1,3],20);
 const {result}=indexSections(values,dims,{1:{axis:0},2:{axis:0},3:{axis:0}},(v,a,d,f)=>f(v,0));
 const graph=middleComponents(result,dims);
 const options=middleInterfaces(graph,1);
 assert.equal(options.length,3);
 const repeated=options.filter(o=>o.neighbour===2);
 assert.equal(repeated.length,2);
 for(const width of [7,11,15,19]){
   const crops=repeated.map(o=>middleCrop(result,dims,graph,1,width,o.index));
   assert.deepEqual(crops.map(c=>c.centre[0]),[2,12]);
   for(const c of crops)assert.deepEqual(c.pair,[1,2]);
   assert.notDeepEqual(crops[0].contact.components,crops[1].contact.components);
 }
 for(const invalid of [-1,99,0.5,"0"])
   assert.throws(()=>middleCrop(result,dims,graph,1,7,invalid),/outside selection/);
 assert.throws(()=>middleCrop(result,dims,graph,3,7,repeated[0].index),/outside selection/);
 assert.equal(middleCrop(result,dims,graph,4),null);
}
console.log("PASS analytical pairs, sealed gap, zero controls and three crop axes");
{
 const shape=[1,1,2];
 const {result}=indexSections(Uint8Array.of(9,2),shape,{2:{axis:2},9:{axis:2}},
   (v,a,d,f)=>{f(v.subarray(0,1),0);f(v.subarray(1),1)});
 const graph=middleComponents(result,shape);
 assert.deepEqual(graph.labels,[9,2]);
 for(const label of [9,2])assert.deepEqual(middleCrop(result,shape,graph,label).pair,[2,9]);
 assert.throws(()=>middleCrop(result,shape,{...graph,labels:[9,3]},9),/Contact mismatch/);
 console.log("PASS reversed discovery order and wrong contact rejection");
}
