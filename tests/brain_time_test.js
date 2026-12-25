"use strict";
const {atlasTransition,atlasSquared}=require("../src/brain_time"),assert=require("node:assert/strict");
const dims=[5,4,3],a=new Uint8Array(60),b=a.slice();
a[0]=a[32]=a[11]=1;b[59]=b[10]=1;
const xyz=i=>[i%5,Math.floor(i/5)%4,Math.floor(i/20)];
for(const m of [a,b])for(const invert of [true,false]){
 const actual=atlasSquared(m,dims,invert);
 for(let i=0;i<60;i++){
   const expected=Math.min(...Array.from(m,(v,j)=>Boolean(v)===invert?Infinity:
     xyz(j).reduce((s,x,k)=>s+(x-xyz(i)[k])**2,0)));
   assert.equal(actual[i],expected);
 }
}
const f=atlasTransition(a,b,1,dims),g=atlasTransition(b,a,1,dims);
assert.deepEqual(f(0),a);assert.deepEqual(f(1),b);
for(const t of [.25,.5,.75])for(const ties of [false,true])assert.deepEqual(f(t,ties),g(1-t,ties));
assert.equal(atlasTransition(a,b,2,dims),null);
assert.throws(()=>f(-.01));assert.throws(()=>f(NaN));
console.log("PASS exact distances, reversal, endpoints, abstention");
