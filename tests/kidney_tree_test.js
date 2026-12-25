"use strict";
const assert=require("node:assert/strict");
const {kidneyTree}=require("../src/kidney_tree");
for(const n of [1,2,3,8,20,42,74,125,211,512]){
 for(const variant of [0,1]){
   const tree=kidneyTree(n,variant);
   assert.deepEqual(tree,kidneyTree(n,variant));
   assert.equal(tree.length,2*n-1);
   const children=tree.map(()=>[]);
   tree.forEach((s,i)=>{
     assert.ok(s.end.every(Number.isFinite));
     assert.ok(Math.hypot(...s.end)<1.2);
     if(!i)return assert.equal(s.parent,-1);
     assert.ok(s.parent>=0&&s.parent<i);
     assert.deepEqual(s.start,tree[s.parent].end);
     children[s.parent].push(s.n);
   });
   assert.equal(children.filter(a=>!a.length).length,n);
   children.forEach((a,i)=>{
     assert.equal(a.length,tree[i].n===1?0:2);
     if(a.length)assert.equal(a[0]+a[1],tree[i].n);
   });
 }
}
for(const n of [0,1.2,513,Infinity])assert.throws(()=>kidneyTree(n));
console.log("PASS topology, tip conservation, determinism, extent and invalid inputs");

for(const [count,mean,cap] of [[3,1.6,1.9],[8,3.1,4.2],[20,4.6,6.5],[42,5.5,7.5],[74,6.3,8.8],[125,7.5,9.9],[211,8.7,10.9]]){
 for(const v of [0,1]){
   const tree=kidneyTree(count,v,[mean,cap]);
   const depths=tree.filter(s=>s.n===1).map(leaf=>{
     let node=leaf,d=0;
     while(node.parent>=0){node=tree[node.parent];d++;assert.ok(d<=Math.round(cap));}
     assert.equal(leaf.depth,d);
     return d;
   });
   assert.equal(depths.length,count);
   assert.equal(Math.max(...depths),Math.round(cap));
   assert.equal(depths.reduce((a,d)=>a+2**(-d),0),1);
   assert.ok(Math.abs(depths.reduce((a,d)=>a+d,0)/count-mean)<.07);
 }
}
for(const t of [[1,2],[2,9],[NaN,5],[5,4]])assert.throws(()=>kidneyTree(8,0,t));
console.log("PASS fitted depths, prefix weights and impossible summaries");
