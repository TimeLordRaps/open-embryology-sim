"use strict";
const assert=require("node:assert/strict");
const {middleDistance,indexSections,indexedMask,middlePayload}=require("../src/middle_index");
const {planeMask}=require("../src/plane_stack");
const {slices}=require("../src/slice_decode");
const {labelProfiles}=require("../src/local_sampling");
for(const dims of [[7,1,1],[1,7,1],[1,1,7],[7,9,5],[9,9,9],[400,389,2],[2,4,390]]){
 const n=dims.reduce((a,b)=>a*b),values=Uint8Array.from({length:n},(_,i)=>dims[0]===9?(i===364?2:i===0?3:1):i%7<3?1:i%7<5?2:3);
 const bytes=[];
 for(let i=0;i<n;i+=127){
   const chunk=values.subarray(i,i+127);
   bytes.push(128+chunk.length,...chunk);
 }
 bytes.push(0);
 const entries={1:{axis:0},2:{axis:1},3:{axis:2}};
 const {result}=indexSections(Uint8Array.from(bytes),dims,entries,slices);
 for(const [code,record] of Object.entries(result)){
   const expected={exposed:0,multiple:0,interfaces:{}};
   for(let i=0;i<n;i++){
     if(values[i]!==+code)continue;
     const adjacent=new Set();
     let stride=1;
     for(const size of dims){
       const coordinate=Math.floor(i/stride)%size;
       if(coordinate)adjacent.add(values[i-stride]);
       if(coordinate+1<size)adjacent.add(values[i+stride]);
       stride*=size;
     }
     adjacent.delete(+code);
     if(adjacent.size)expected.exposed++;
     if(adjacent.size>1)expected.multiple++;
     for(const other of adjacent)expected.interfaces[other]=(expected.interfaces[other]||0)+1;
   }
   assert.deepEqual(record.boundary,expected);
   // Direct coordinate search independently checks both wavefronts.
   if(n<10000){
     const counts={all:[0,0],inPlane:[0,0],throughPlane:[0,0]};
     let union=0;
     const [w,h,d]=dims;
     for(let i=0;i<n;i++){
       if(values[i]!==+code)continue;
       const best={all:3,inPlane:3,throughPlane:3};
       for(let dz=-2;dz<=2;dz++)for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
         const dist=Math.abs(dx)+Math.abs(dy)+Math.abs(dz);
         if(dist>2)continue;
         const x=i%w+dx,y=Math.floor(i/w)%h+dy,z=Math.floor(i/(w*h))+dz;
         if(x<0||x>=w||y<0||y>=h||z<0||z>=d||values[x+w*(y+h*z)]===+code)continue;
         best.all=Math.min(best.all,dist);
         if(!dz)best.inPlane=Math.min(best.inPlane,dist);
         if(!dx&&!dy)best.throughPlane=Math.min(best.throughPlane,dist);
       }
       if(best.inPlane<=2||best.throughPlane<=1)union++;
       for(const key in best)for(let k=best[key];k<=2;k++)counts[key][k-1]++;
     }
     assert.deepEqual(record.layers,counts);
     assert.equal(middleDistance(record,[4,4.5,10],10),union);
     assert.equal(middleDistance(record,[4,4.5,10.001],10),counts.inPlane[1]);
     for(const pitch of [[3,3,10],[4,6,10],[4,4,6],[4,4,5],[4,NaN,10]])
       assert.equal(middleDistance(record,pitch,10),null);
   }
   const a=record.axis;
   const p=labelProfiles(values,dims,+code)[a];
   assert.deepEqual([...record.profile],[...p]);
   for(const i of new Set([0,Math.min(1,dims[a]-1),Math.floor(dims[a]/2),dims[a]-1]))
     assert.deepEqual(indexedMask(record,dims,a,i),planeMask(values,dims,+code,a,i));
   assert.throws(()=>indexedMask(record,dims,a,dims[a]));
 }
 if(dims[0]===400)assert(result[1].blocks.length>1);
 assert.throws(()=>indexSections(Uint8Array.from(bytes.slice(1)),dims,entries,slices));
}
// A single enclosed cell has six contacts with one label, even though
// only one cell is exposed. A corner has three, with no exterior faces.
for(const [position,expected] of [[13,[2,2,2]],[0,[1,1,1]]]){
 const data=new Uint8Array(27);
 data[position]=1;
 const {result}=indexSections(Uint8Array.of(155,...data,0),[3,3,3],{1:{axis:0}},slices);
 assert.deepEqual(result[1].faces,{0:expected});
 assert.deepEqual(result[1].boundary.interfaces,{0:1});
}
const pair=indexSections(Uint8Array.of(132,1,2,1,2,0),[2,2,1],{1:{axis:1},2:{axis:2}},slices);
assert.deepEqual(pair.result[1].faces[2],[2,0,0]);
assert.deepEqual(pair.result[1].faces[2],pair.result[2].faces[1]);
assert.throws(()=>middlePayload(new Uint8Array(100)));
console.log("PASS row boundaries, multiple blocks, all axes, compressed stream rejection");
