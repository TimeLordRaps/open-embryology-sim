"use strict";
const assert=require("node:assert/strict");
const {nativePlane}=require("../src/stage_native");
const tissue=(code,...entries)=>({code,runs:{blocks:[Uint32Array.from(entries)],used:entries.length}});
const plane={section:{dims:[4,2,3]},tissues:[tissue("255",0,2,6,2,8,1,10,1,23,1),tissue(33,2,2,4,1,9,1)]};
assert.deepEqual([...nativePlane(plane,0)],[255,255,33,33,33,0,255,255]);
assert.deepEqual([...nativePlane(plane,1)],[255,33,255,0,0,0,0,0]);
assert.deepEqual([...nativePlane(plane,2)],[0,0,0,0,0,0,0,255]);
for(const z of [-1,3,.5,NaN])assert.throws(()=>nativePlane(plane,z));
for(const t of [tissue(3,8,1),tissue(3,11,2),tissue(256,12,1)])
 assert.throws(()=>nativePlane({...plane,tissues:[...plane.tissues,t]},1));
const blocks=[new Uint32Array(65536),Uint32Array.of(65536,1)];
for(let j=0;j<65536;j+=2){blocks[0][j]=j;blocks[0][j+1]=1}
const large={section:{dims:[256,256,2]},tissues:[{code:2,runs:{used:65538,blocks}}]};
assert.equal(nativePlane(large,1)[0],2);
assert.equal(nativePlane(large,0).filter(Boolean).length,32768);
console.log("PASS exact planes, zero gaps, high codes, row and storage boundaries, overlaps and invalid depths");

const {nativeSurface,surfaceLight}=require("../src/stage_native");
function compareRays(input,labels){
 const [w,h,d]=input.section.dims;
 const slices=Array.from({length:d},(_,z)=>nativePlane(input,z));
 for(const visible of labels)for(const fromEnd of [false,true])for(let end=0;end<d;end++){
   const {codes,depths}=nativeSurface(input,end,visible,fromEnd);
   for(let i=0;i<w*h;i++){
     let hit=-1,code=0;
     for(let j=0;j<=end;j++){
       const z=fromEnd?end-j:j;
       if(visible.has(slices[z][i])){hit=z;code=slices[z][i];break}
     }
     assert.equal(codes[i],code);
     assert.equal(depths[i],hit);
     if(hit>=0)assert.ok(Number.isFinite(surfaceLight(depths,i,w,fromEnd)));
   }
 }
}
compareRays(plane,[new Set(),new Set([33]),new Set([255]),new Set([33,255])]);
compareRays(large,[new Set([2])]);
const irregular={section:{dims:[7,4,6]},tissues:[]};
for(let k=1;k<=5;k++){
 const entries=[];
 for(let i=0;i<168;i++)if((i*i+Math.floor(i/7)*3)%7===k)entries.push(i,1);
 irregular.tissues.push(tissue(k,...entries));
}
compareRays(irregular,[new Set([1,3,4]),new Set([2,5]),new Set([1,2,3,4,5])]);
assert.throws(()=>nativeSurface(plane,3,new Set(),true));
console.log("PASS first visible codes and hit depths against exhaustive scans, hidden labels, empty rays and both directions");
