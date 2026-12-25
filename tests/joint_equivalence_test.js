"use strict";
const assert=require("node:assert/strict");
const {sparsePiecePool:solve}=require("../src/stage_network");
const graph={codes:[1,2,3,1],sizes:[2,7,3,5],regions:[0,0,0,1],left:[0,1],right:[1,2],weights:[3,5],target:1,initial:7};
const targets=[3,1,2].map(target=>({target,initial:[0,7,7,3][target],rate:1}));
let worst=0,n=0;
function close(a,b){
 const error=Math.abs(a-b);
 assert.ok(error<1e-10,JSON.stringify({a,b}));
 worst=Math.max(error,worst);
}
for(const time of [0,.1,1,5])for(const speed of [0,.1,1,20])for(const rate of [0,.5,2,10]){
 const same=solve(graph,time,speed,1,targets.map(x=>({...x,rate})));
 const decay=Math.exp(-rate*time);
 for(const [i,row] of same.entries()){
   close(row.remaining,decay);
   close(row.concentration,decay);
   close(row.selected,targets[i].initial/17*(1-decay));
   for(const c of row.local)close(c,decay);
 }
 for(const x of targets){
   const one=solve({...graph,target:x.target,initial:x.initial},time,speed,rate);
   const joint=solve(graph,time,speed,1,targets.map(y=>({...y,rate:x===y?rate:1})));
   const match=joint[targets.indexOf(x)];
   for(const key of ["selected","remaining","concentration"])close(match[key],one[key]);
   assert.equal(match.local.length,one.local.length);
   match.local.forEach((v,i)=>close(v,one.local[i]));
   close(joint.reduce((s,y)=>s+y.selected,match.remaining),1);
   n++;
 }
}
for(const invalid of [[],[targets[0],targets[0]],[{target:4,rate:1,initial:3}],[{...targets[0],initial:4}]])
 assert.throws(()=>solve(graph,1,.1,1,invalid));
console.log(n,"single-rate comparisons and 64 uniform cases passed. Maximum absolute difference",worst);
