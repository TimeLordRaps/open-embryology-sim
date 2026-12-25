"use strict";
const assert=require("node:assert/strict");
const {sectionFrame}=require("../src/section_scene");
const {sectionPath}=require("../src/section_path");
const {diffuseField}=require("../src/voxel_transport");
for(const axis of [0,1,2]){
 const dims=[16,17,18],pos=[1,9,16],spacing=[2,3,5];
 pos[axis]=7;
 const values=new Uint16Array(dims.reduce((a,b)=>a*b));
 const stride=[1,dims[0],dims[0]*dims[1]];
 const [u,v]=[0,1,2].filter(d=>d!==axis);
 for(let i=0;i<values.length;i++){
   const p=dims.map((n,d)=>Math.floor(i/stride[d])%n);
   if((p[u]===pos[u]&&p[v]===pos[v])||(p[u]+p[v]*3+p[axis])%7===0)values[i]=301;
 }
 const t=sectionPath(values,dims,pos,301,axis,[4,10],spacing,diffuseField);
 assert.equal(t.status,"SYNTHETIC");
 for(let n=0;n<=5;n++){
   const visible=new Set([4,10,...t.evidence.adaptive.slice(0,n).map(s=>s.plane)]);
   const guard=new Proxy(values,{get(a,key){
     const k=Math.floor(Number(key)/stride[axis])%dims[axis];
     assert(visible.has(k),"accessed a hidden plane");
     return a[key];
   }});
   const f=sectionFrame(t,guard,dims,n);
   assert.deepEqual(f.visible,visible);
   assert.deepEqual(f.pitch,[spacing[u],spacing[v],spacing[axis]]);
   assert.equal(f.status,n===5?"CONNECTED":"UNKNOWN");
   const expected=[];
   for(let i=0;i<values.length;i++){
     const p=dims.map((m,d)=>Math.floor(i/stride[d])%m);
     if(values[i]===301&&visible.has(p[axis])&&Math.abs(p[u]-pos[u])<=5&&Math.abs(p[v]-pos[v])<=5)
       expected.push([p[u]-Math.max(0,pos[u]-5),p[v]-Math.max(0,pos[v]-5),p[axis]-4]);
   }
   assert.deepEqual(f.cells.sort(),expected.sort());
 }
}
console.log("PASS 18 observed-only frames across three axes");
