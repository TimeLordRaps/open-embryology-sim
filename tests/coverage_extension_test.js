"use strict";
const assert=require("node:assert/strict");
const {extendCoverage}=require("../src/coverage_extension");
const dims=[100,100,2],pitches={centres:[100,50,10],edges:[50,100,10],table:[50,50,300]};
const line=[3,6,9,12,15,18];
const small=extendCoverage(line,dims,pitches,[1],0);
assert.equal(small.remaining,3);
assert.equal(small.status,"SAMPLE_LIMIT");
assert.deepEqual(extendCoverage(line,dims,pitches,[1]).faces,[6]);
assert.throws(()=>extendCoverage([0],dims,pitches,[1]));
assert.throws(()=>extendCoverage(line,dims,pitches,[1,1]));
assert.throws(()=>extendCoverage(line,dims,{...pitches,edges:[0,2,3]},[1]));
const exact={centres:[250,1,1],edges:[1,1,1],table:[1,1,1]};
assert.equal(extendCoverage([3,6],dims,exact,[1]).before,0);
for(let seed=1;seed<=40;seed++){
 const coords=Array.from({length:101},(_,i)=>[(i*seed)%99+.5,(i*13+seed)%100,i%2]);
 const faces=coords.map(([x,y,z])=>3*(x+.5+100*y+10000*z));
 const plan=extendCoverage(faces,dims,pitches,[1,2],seed);
 const chosen=[1,2];
 function distances(){
   return coords.map(a=>Math.min(...chosen.map(j=>Math.hypot(...a.map((v,k)=>(v-coords[j-1][k])*[100,100,300][k])))));
 }
 for(const face of plan.faces){
   const ds=distances();
   assert(ds[face-1]>250&&Math.abs(ds[face-1]-Math.max(...ds))<1e-9);
   chosen.push(face);
 }
 assert.equal(plan.remaining,distances().filter(d=>d>250).length);
}
console.log("PASS exact threshold, exhausted budget, invalid contacts and 40 independent dense comparisons");
