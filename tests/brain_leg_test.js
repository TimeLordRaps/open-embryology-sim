"use strict";
const assert=require("node:assert/strict"),fs=require("fs"),vm=require("vm");
for(const file of ["src/brain_constrain.js","src/brain_joint_time.js","src/brain_replay.js","src/brain_spatial.js"])
 vm.runInThisContext(fs.readFileSync(require.resolve("../src/"+file),"utf8"));
let seed=17;
function sample(){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return seed>>>30;
}
let improved=0,unchanged=0;
for(let trial=0;trial<12;trial++){
 const a=Uint8Array.from({length:729},()=>sample()%2),b=Uint8Array.from(a,x=>sample()<2?x:sample()%2);
 const leg=spatialLeg(a,b,9,9),before=atlasReplay(a,b,9,9);
 for(const steps of [10,20,2,7,10]){
   const end=leg(steps,steps);
   assert.deepEqual(end.data,b);
   assert.equal(end.saved,before(steps,steps).remaining-end.remaining);
   if(end.saved>0)improved++;
   else unchanged++;
   let previous=b;
   for(let t=steps-1;t>=0;t--){
     const frame=leg(t,steps),counts=new Uint32Array(10);
     for(let i=0;i<a.length;i++){
       counts[frame.data[i]]++;
       if(previous[i]!==frame.data[i]){
         assert.equal(previous[i],b[i]);
         assert.equal(frame.data[i],a[i]);
       }
     }
     assert.deepEqual(frame.counts,counts);
     if(t<=steps/2)assert.deepEqual(frame.data,before(t,steps).data);
     previous=frame.data;
   }
 }
}
assert.ok(improved&&unchanged);
console.log("PASS reverse seeking, counts, anchors, alternate and original orders",improved,unchanged);

