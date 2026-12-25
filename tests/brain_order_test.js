"use strict";
const assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs");
const ctx=vm.createContext({Uint8Array});
for(const file of ["src/brain_grid.js","src/brain_constrain.js","src/brain_order.js"])vm.runInContext(fs.readFileSync(file,"utf8"),ctx);
// A synthetic grid: the CHN template grid size is read from a label map header at run time and
// is not written in the repository (src/brain_grid.js).
ctx.setBrainGrid([7,7,7]);
const source=new Uint8Array(7**3),at=(x,y)=>x+7*y+147;
for(let i=1;i<=5;i++)source[at(i,3)]=1;
// Both proposals reroute a bridge, but in opposite directions. Their common
// deletion alone would disconnect the original.
function detour(y){
 const next=source.slice();
 next[at(3,3)]=0;
 for(let x=2;x<=4;x++)next[at(x,y)]=1;
 return next;
}
const out=ctx.agreedBrainEdits(source,detour(2),detour(4),7,7);
assert.equal(out.requested,1);
assert.equal(out.changed,0);
assert.deepEqual(out.data,source);
const a=new Uint8Array(7**3),b=a.slice(),t=a.slice();
a[1]=t[1]=6;b[1]=7;
a[2]=7;b[2]=t[2]=6;
assert.equal(ctx.orderSensitivity(a,b,t,0).union,2);
assert.equal(ctx.orderSensitivity(a,b,t,0).sections[0],0);
const d=ctx.orderSensitivity(a,b,t,6);
assert.equal(d.first,1);assert.equal(d.second,1);assert.equal(d.sections[0],2);
assert.throws(()=>ctx.orderSensitivity(a.subarray(1),b.subarray(1),t.subarray(1),0));
console.log("PASS bridge rejection, combined occupancy and matched direction");
