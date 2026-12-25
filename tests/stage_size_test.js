"use strict";
const assert=require("node:assert/strict");
const {stageComparison,transformStage}=require("../src/stage_geometry");
const {scaledStage,stageExtent}=require("../src/stage_scale");
const points=[[2,7,4],[6,8,5],[16,4,7],[14,2,12],[6,3,6],[9,18,5],[7,6,24],[11,17,13]];
// Same anatomy, varying empty margins. All axes retain the same pitch.
const grids=[[20,21,27],[33,36,51],[45,40,31]];
const labels=grids.map((dims,i)=>{
 const g={dims,specimen:"CS13-836"};
 const raw=Object.fromEntries(points.map((p,k)=>{
   const centre=p.map((v,j)=>(v+i+0.5)/dims[j]);
   return ["p"+k,{centre,points:Float64Array.from(centre),count:1}];
 }));
 const extent=stageExtent(g,dims,{planes:dims[2],pitches:{edges:[1,1,1]}},"edges","shape");
 return scaledStage(raw,extent,"p0");
});
for(const method of ["pair","proper","rotation","joint"])for(const ref of [0,1,2]){
 const base=stageComparison(labels,"p0",ref,method);
 assert(base.some(r=>r.error>.01));
 const rows=stageComparison(labels,"p0",ref,method,true);
 for(const [i,r] of rows.entries()){
   assert(r.error<1e-10);
   for(const f of [r.fit,...r.variants.map(v=>v.fit)]){
     const mapped=transformStage(f,labels[i].p0.points);
     assert(Math.hypot(...mapped.map((x,j)=>x-labels[ref].p0.centre[j]))<1e-10);
   }
 }
 const changed=structuredClone(labels);
 changed[1].p0.centre=[3,4,5];
 const mutant=stageComparison(changed,"p0",ref,method,true);
 const fits=rows=>rows.map(r=>[r.fit,...r.variants.slice().sort((a,b)=>a.omit.localeCompare(b.omit)).map(v=>v.fit)]);
 assert.deepEqual(fits(mutant),fits(rows));
}
const flat=structuredClone(labels);
for(const p of Object.values(flat[0]))p.centre=[0,0,0];
assert.throws(()=>stageComparison(flat,"p0",1,"pair",true));
console.log("PASS unequal padding, transformed points, target isolation and zero spread");
