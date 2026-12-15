"use strict";
const assert=require("node:assert/strict");
const {stageComparison,transformStage}=require("../src/stage_geometry");
let seed=774;
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const point=()=>[random(),random(),random()];
const names=["Heart_lumen","Myocardium","A","B","C","D","E","F","G","H"];
const labels=Array.from({length:3},()=>Object.fromEntries(names.map(n=>[n,{centre:point()}])));
const dist=(a,b)=>Math.hypot(...a.map((x,j)=>x-b[j]));
let pairs=0;
for(const match of [false,true])for(const ref of [0,1,2]){
 const run=x=>stageComparison(x,"Heart_lumen",ref,"regional",match);
 const rows=run(labels);
 const changed=structuredClone(labels);
 for(const g of changed){
   g.Myocardium.centre=[8,9,10];
   g.Heart_lumen.centre=[-2,0,4];
 }
 const fits=rows=>rows.map(r=>[r.fit,...r.variants.slice().sort((a,b)=>a.omit.localeCompare(b.omit)).map(v=>v.fit)]);
 assert.deepEqual(fits(rows),fits(run(changed)));
 for(const group of fits(rows))for(const f of group){
   if(!f.field)continue;
   assert(f.field.bound<=.5+1e-14&&f.field.gain<=1&&f.field.gain>0);
   for(let k=0;k<100;k++){
     const a=point(),b=k===0?[100,-200,300]:point();
     const ratio=dist(transformStage(f,a),transformStage(f,b))/(dist(a,b)*(f.factor??1));
     assert(ratio>=1-f.field.bound-1e-10&&ratio<=1+f.field.bound+1e-10);
     pairs++;
   }
 }
}
const rigid=stageComparison([labels[0],labels[0],labels[0]],"A",0,"regional");
assert(rigid.every(r=>r.error<1e-10));
console.log("PASS",pairs,"separations, target and paired-label isolation, identity");
