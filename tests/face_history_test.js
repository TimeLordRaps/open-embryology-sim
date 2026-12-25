"use strict";
const assert=require("node:assert/strict");
const {faceHistory}=require("../src/face_history");
const {scanEnvelope}=require("../src/envelope_scan");
function run(...pairs){return {used:pairs.length,blocks:[Uint32Array.from(pairs)]}}
const pitch=[5,7,11];
for(const [axis,p] of [1,3,9].entries()){
 for(const selected of [1,2]){
   const records={1:run(0,1),2:run(p,1)};
   const args=[records,[3,3,3],3*p+axis,selected,pitch];
   const exact=t=>-.5*Math.expm1(-2*t/pitch[axis]);
   const samples=faceHistory(...args,{low:exact(5),high:exact(5)});
   assert.equal(samples.length,51);
   for(const {seconds,low,high} of samples){
     assert.ok(low<=exact(seconds)&&exact(seconds)<=high&&high-low<2e-9);
   }
   assert.throws(()=>faceHistory(...args,{low:.9,high:1}),/Endpoint mismatch/);
 }
}
// Asymmetric grid with three labels, a hole and spans crossing crop boundaries.
const records={1:run(0,35,80,34),2:run(35,45,115,45),3:run(160,80)};
const dims=[80,3,1],locations=[105],selected=1;
const pitches={table:pitch,centres:pitch,edges:pitch};
const bounds=Object.fromEntries(Object.keys(pitches).map(k=>[k,{low:1,high:1}]));
const history=faceHistory(records,dims,105,selected,pitch,{low:0,high:1});
for(const s of history){
 const params={a:1,b:0,ka:0,kb:0,speed:1,seconds:s.seconds};
 let seen=0;
 scanEnvelope({records,dims,locations,selected,params,pitches,bounds},(k,i,low,high)=>{
   assert.ok(low<=s.high&&high>=s.low);seen++;
 });
 assert.equal(seen,3);
}
console.log("306 exact comparisons and 51 full-grid time points passed");
