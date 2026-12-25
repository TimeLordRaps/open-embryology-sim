"use strict";
const assert=require("node:assert/strict");
const {stageComparison,transformStage}=require("../src/stage_geometry");
const points=[[.1,.27,.4],[.23,.6,.18],[.62,.09,.42],[.7,.24,.12],[.6,.3,.6],[.37,.18,.5],[.9,.6,.24],[.75,.1,.33]];
const maps=[p=>p,([x,y,z])=>[.8*x-.6*y+.12,.6*x+.8*y-.03,z+.17],([x,y,z])=>[y,z,x]];
const labels=maps.map(f=>Object.fromEntries(points.map((p,i)=>['p'+i,{centre:f(p)}])));
for(let ref=0;ref<3;ref++){
 const rows=stageComparison(labels,"p0",ref,"rotation");
 for(const [i,r] of rows.entries()){
   for(const f of [r.fit,...r.variants.map(v=>v.fit)]){
     for(const p of points){
       const x=transformStage(f,maps[i](p));
       assert(Math.hypot(...x.map((a,j)=>a-maps[ref](p)[j]))<1e-10);
     }
   }
 }
}
const reflected=structuredClone(labels);
for(const p of Object.values(reflected[1]))p.centre[0]*=-1;
assert(stageComparison(reflected,"p0",0,"rotation")[1].error>1e-4);
const flat=structuredClone(labels);
for(const p of Object.values(flat[1]))p.centre[2]=0;
assert.throws(()=>stageComparison(flat,"p0",0,"rotation"));
console.log("PASS directional rotation, translation, reflection and flat input");
