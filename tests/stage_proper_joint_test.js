"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const ctx=vm.createContext({});
for(const p of ["src/stage_geometry.js","src/stage_proper_joint.js"])
 vm.runInContext(fs.readFileSync(p,"utf8"),ctx);
const points=[[.1,.27,.4],[.23,.6,.18],[.62,.09,.42],[.7,.24,.12],[.6,.3,.6],[.37,.18,.5],[.9,.6,.24],[.75,.1,.33]];
const names=["Heart_lumen","Myocardium","a","b","c","d","e","f"];
let cases=0;
for(const resize of [false,true])for(const mirror of [false,true])for(let ref=0;ref<3;ref++){
 const maps=[p=>p,([x,y,z])=>[1-y,mirror?-x:x,z],([x,y,z])=>[z,1-x,1-y]];
 const labels=maps.map((f,i)=>Object.fromEntries(points.map((p,k)=>[names[k],{centre:f(p).map(x=>x*(resize?i+1:1))}])));
 const run=()=>ctx.viewerComparison(labels,names[0],ref,"jointProper",resize);
 const rows=run();
 let residual=0;
 for(const [i,row] of rows.entries()){
   assert.equal(row.keys.length,6);
   assert.equal(row.variants.length,i===ref?0:6);
   for(const f of [row.fit,...row.variants.map(v=>v.fit)]){
     const [a,b,c]=f.order;
     const parity=(b-a)*(c-a)*(c-b)/2;
     assert.equal(parity*f.sign[0]*f.sign[1]*f.sign[2],1);
     for(const k of names){
       const q=ctx.transformStage(f,labels[i][k].centre);
       residual+=Math.hypot(...q.map((v,j)=>v-labels[ref][k].centre[j]));
     }
     cases++;
   }
 }
 assert(mirror?residual>0.1:residual<1e-10);
 const fits=x=>JSON.stringify(x.map(r=>[r.fit,...r.variants.slice().sort((a,b)=>a.omit.localeCompare(b.omit)).map(v=>v.fit)]));
 labels[1].Heart_lumen.centre=[10,20,30];
 labels[2].Myocardium.centre=[3,-4,5];
 assert.equal(fits(rows),fits(run()));
}
console.log("PASS",cases,"transforms, parity, reflection rejection, scaling and paired exclusions");
