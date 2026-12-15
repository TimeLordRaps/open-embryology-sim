"use strict";
const assert=require("node:assert/strict");
const {stageFaces}=require("../src/stage_faces");
const {contactShares}=require("../src/stage_contact_forecast");
const {gapGeometry}=require("../src/stage_gap");
const entries={1:{name:"Z"},2:{name:"A"},7:{name:"B"}};
let tested=0,unknown=0;
function check(dims,planes){
 const [w,h,d]=dims;
 function scan(layers){
   const grid=stageFaces(dims,entries);
   layers.forEach((plane,z)=>grid.visit(plane,z));
   return {faces:grid.result(),samples:grid.samples,replacement:grid.replacement};
 }
 const output=scan(planes);
 const read=z=>Uint8Array.from(planes[z],v=>entries[v]?v:0);
 const build=(start,n,mode)=>gapGeometry({entries,dims},output,start,n,mode,read(start-1),read(start+n));
 for(let n=1;n<=d-2;n++)for(let z=1;z+n<d;z++)for(const mode of ["left","right","nearest"]){
   const actual=build(z,n,mode),layers=planes.slice();
   for(let k=z;k<z+n;k++)
     layers[k]=planes[mode==="left"||mode==="nearest"&&k-z+1<=z+n-k?z-1:z+n];
   const expected=scan(layers).faces;
   const lost=Object.keys(entries).filter(k=>!expected[k]).map(k=>entries[k].name);
   assert.deepEqual(actual.lost.slice().sort(),lost.sort());
   for(const pitch of [[1,1,1],[2,7,11]]){
     const rows=actual.shares(pitch);
     if(lost.length){assert.equal(rows,null);unknown++;continue}
     const truth=contactShares(entries,expected,pitch);
     assert.equal(rows.length,truth.length);
     rows.forEach(({a,b,share},i)=>{
       assert.equal(a,truth[i].a);assert.equal(b,truth[i].b);
       assert.ok(Math.abs(share-truth[i].share)<1e-14);
     });
     tested++;
   }
 }
 assert.throws(()=>build(1,1,"other"));
 assert.throws(()=>build(0,2,"left"));
 assert.throws(()=>build(1,d-1,"right"));
}
check([6,4,10],Array.from({length:10},(_,z)=>Uint8Array.from({length:24},(_,i)=>
 [0,1,2,7,255,2,1,7,3,0,1][(i*i+3*i*z+z)%11])));
check([1,1,7],[1,0,2,255,7,1,2].map(v=>Uint8Array.of(v)));
assert.ok(tested&&unknown);
console.log("PASS rebuilt gap cases",tested,"unknown",unknown);
