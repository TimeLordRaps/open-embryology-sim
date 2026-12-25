"use strict";
const assert=require("node:assert/strict");
const {collector,identifiers,compare}=require("../src/intermediate");
assert.deepEqual([...identifiers([[0,"A"],[2,"B"],[3,"B"],[4,"Exterior"],[5,"C"]])],[["C",5]]);
for(let k=0;k<4;k++){
 const g=collector([7,6,5],k),expected=[];
 for(let z=0;z<5;z++){
   const plane=Uint8Array.from({length:42},(_,i)=>42*z+i);
   g.visit(plane,z);
   for(let i=0;i<42;i++)if([i%7,Math.floor(i/7),z].every(n=>n%4===k))expected.push(42*z+i);
 }
 const v=g.finish([1,2,3],new Map());
 assert.deepEqual([...v.raw],expected);
 assert.deepEqual(v.steps,[4,8,12]);
}
assert.throws(()=>collector([8,8,8],0).finish([1,1,1],new Map()));
assert.throws(()=>collector([8,8,8],0).visit(new Uint8Array(64),1));
const ids=new Map(["A","B","C","D","E"].map((n,i)=>[n,i+1]));
function fixture(drop){
 const g=collector([12,12,12],0);
 for(let z=0;z<12;z++){
   const plane=new Uint8Array(144);
   if(z===0){plane[0]=1;plane[8]=2;plane[96]=3;}
   if(z===8){plane[0]=4;if(!drop)plane[104]=5;}
   g.visit(plane,z);
 }
 return g.finish([1,2,3],ids);
}
const v=fixture(false);
const rows=compare(v,[v,fixture(true)]);
assert.equal(rows.length,10);
for(const r of rows)assert.deepEqual(r.effects,[[1,1,1],null]);
console.log("PASS sample coordinates, identity, missing label and incomplete grids");
const {nearest,collect,separation}=require("../src/landmark");
const cloud=Array.from({length:277},(_,i)=>[i%9,(i*17)%51,(i*37)%83]);
const query=nearest(cloud);
for(let i=-10;i<300;i++){
 const q=[i/3,i%47,i*.57];
 const brute=Math.min(...cloud.map(p=>Math.hypot(...p.map((x,j)=>x-q[j]))));
 assert.ok(Math.abs(query(q)-brute)<1e-10);
}
assert.throws(()=>nearest([]));
const samples=collect(v,["E"]).get("E"),names=[...ids.keys()];
assert.deepEqual(samples,[[10,20,30]]);
assert.deepEqual(separation([v,v],names,"E",samples,samples),[[1,1,0,0],[1,1,0,0]]);
const displaced=[[10,20,54]];
const results=separation([v,v],names,"E",samples,displaced);
for(const [n,near,median,tail] of results){
 assert.equal(n,1);assert.equal(near,0);
 assert.ok(Math.abs(median-24/Math.sqrt(224))<1e-12);
 assert.equal(tail,median);
}
assert.equal(separation([v,v],names,"E",samples,[]),null);
console.log("PASS exhaustive distances, unequal steps, displacement and missing evidence");
