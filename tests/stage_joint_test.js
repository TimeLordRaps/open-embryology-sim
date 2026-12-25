"use strict";
const assert=require("node:assert/strict");
const {stageComparison,transformStage}=require("../src/stage_geometry");
const points=[[.1,.27,.4],[.23,.6,.18],[.62,.09,.42],[.7,.24,.12],[.6,.3,.6],[.37,.18,.5],[.9,.6,.24],[.75,.1,.33]];
const maps=[p=>p,([x,y,z])=>[1-y,x,z],([x,y,z])=>[z,1-x,1-y]];
const labels=maps.map(f=>Object.fromEntries(points.map((p,i)=>['p'+i,{centre:f(p)}])));
const close=(a,b)=>assert(Math.hypot(...a.map((x,j)=>x-b[j]))<1e-12);
for(const method of ["pair","joint"])for(let ref=0;ref<3;ref++){
 const rows=stageComparison(labels,"p0",ref,method);
 for(const [j,r] of rows.entries()){
   assert(!r.keys.includes("p0"));
   for(const f of [r.fit,...r.variants.map(v=>v.fit)]){
     for(const p of points)close(transformStage(f,maps[j](p)),maps[ref](p));
   }
 }
 const copy=structuredClone(labels);
 copy[1].p0.centre=[.1,.1,.1];
 const changed=stageComparison(copy,"p0",ref,method);
 assert.deepEqual(changed.map(r=>r.fit),rows.map(r=>r.fit));
}
const flat=structuredClone(labels);
for(const p of Object.values(flat[0]))p.centre[2]=0;
assert.throws(()=>stageComparison(flat,"p0",1,"joint"));
assert.throws(()=>stageComparison(labels,"p0",1,"invalid"));
console.log("PASS known transforms, withheld target mutation and degenerate input");
