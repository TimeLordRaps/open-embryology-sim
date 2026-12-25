"use strict";
const assert=require("node:assert/strict");
const {sample,audit}=require("../src/phase_alignment");
const v={dims:[5,4,3],spacing:[1,2,3],values:Uint8Array.from({length:60},(_,i)=>i+1)};
const seen=[];
for(let k=0;k<8;k++){
 const a=sample(v,k);
 assert.deepEqual(a.steps,[2,4,6]);
 const expected=[];
 for(let i=0;i<60;i++){
   const phase=i%5%2+2*(Math.floor(i/5)%4%2)+4*(Math.floor(i/20)%2);
   if(k===phase)expected.push(i+1);
 }
 assert.deepEqual([...a.raw],expected);
 seen.push(...a.raw);
}
assert.equal(new Set(seen).size,60);
assert.throws(()=>sample(v,8));
const names=["a","b","c","d","e"];
const model={...v,dims:[6,6,6],values:new Uint8Array(216),ids:new Map(names.map((n,i)=>[n,i+1]))};
for(let i=0;i<216;i++){
 const x=i%6,y=Math.floor(i/6)%6,z=Math.floor(i/36);
 model.values[i]=[1,2,3,4,5][(x>>1)+3*(y>>1)+9*(z>>1)===9?4:
   [0,2,6,8].indexOf((x>>1)+3*(y>>1)+9*(z>>1))]||0;
}
for(const row of audit([model,model],names))assert.deepEqual(row.effects,Array(8).fill(0));
model.values[0]=0;
for(const row of audit([model,model],names))assert.deepEqual(row.effects,[null,...Array(7).fill(0)]);
