"use strict";
const assert=require("node:assert/strict");
const {guidedSections,resolveGuidance}=require("../src/guided_sampling");
// Derived from the de Bakker atlas; built locally into data/derived/ (licence not cleared). Without it: SKIP.
const data=require("../src/derived").loadDerived("guided_catalog.js");
let trials=0;
for(const [hash,g] of Object.entries(data.catalog)){
 for(const key of Object.keys(g.entries)){
   const label=Number(key),item=resolveGuidance(data,hash,g.dims,label);
   assert(item);
   assert.equal(resolveGuidance(data,"0".repeat(64),g.dims,label),null);
   assert.equal(resolveGuidance(data,hash,[1,2,3],label),null);
   assert.equal(resolveGuidance(data,hash,g.dims,9999),null);
   const bad=structuredClone(data);
   bad.catalog[hash].entries[key].cuts[0][1]=0;
   assert.equal(resolveGuidance(bad,hash,g.dims,label),null);
   const profile=Array.from({length:g.dims[item.axis]},(_,i)=>i%7===0?i+1:0);
   for(const [m,mode] of ["aligned","spread"].entries()){
     const c=item.cuts[m],planes=[];
     let misses=0;
     for(let t=0;t<1000;t++){
       const indices=c.slice(1).map((end,i)=>Math.floor((c[i]*(1000-t)+end*t)/1000));
       const counts=indices.map(i=>profile[i]);
       const weighted=counts.reduce((s,x,i)=>s+x*(c[i+1]-c[i]),0);
       if(!weighted)misses++;
       planes.push([indices,weighted]);
     }
     for(const [t,[indices,weighted]] of planes.entries()){
       const p=guidedSections(profile,item,mode,t);
       assert.deepEqual(p.indices,indices);
       assert.equal(p.estimate,weighted);
       assert.equal(p.missedPositions,misses);
       assert.equal(p.missedAll,weighted===0);
       trials++;
     }
     assert.throws(()=>guidedSections(profile,item,mode,1000));
   }
 }
}
assert.equal(trials,40000);
console.log("PASS",trials,"guided settings");
