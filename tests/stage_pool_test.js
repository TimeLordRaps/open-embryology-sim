"use strict";
const assert=require("node:assert/strict");
const {stagePoolBalance:balance}=require("../src/specimen3512");
for(const s of [0,1e-12,.25,.8,1])for(const r of [0,.1,1,2,100])for(const t of [0,1e-14,.1,1,100]){
 const {selected,other,remaining,demand}=balance(s,r,t);
 for(const x of [selected,other,remaining])assert.ok(x>=0&&x<=1);
 assert.ok(Math.abs(selected+other+remaining-1)<1e-14);
 const half=balance(s,r,t/2);
 assert.ok(Math.abs(half.remaining**2-remaining)<1e-14);
 assert.ok(Math.abs(half.selected*(1+half.remaining)-selected)<1e-14);
 if(r===1)assert.equal(demand,1);
 if(!r||!s||!t)assert.equal(selected,0);
}
for(const args of [[NaN,1,1],[1.1,1,1],[1,-1,1],[1,1,Infinity],[1,1,101]])assert.throws(()=>balance(...args),RangeError);
const exact=balance(.25,2,1).remaining;
const errors=[32,64,128,256].map(n=>Math.abs((1-1.25/n)**n-exact));
assert.ok(errors.slice(1).every((e,i)=>e<errors[i]*.51));
console.log("Pool checks passed. Forward Euler absolute errors",errors);

for(const supply of [0,1e-12,.5,3,100]){
 for(const share of [0,.25,1])for(const ratio of [0,1,100])for(const time of [0,1e-14,.001,1,100]){
   const p=balance(share,ratio,time,supply);
   assert.ok(p.remaining>=p.closed-1e-15&&p.remaining<=1+1e-15);
   assert.ok(p.supplied>=0&&p.supplied<=supply*time);
   assert.ok(Math.abs(p.selected+p.other+p.remaining-1-p.supplied)<1e-12*(1+p.supplied));
   if(!supply||!time||!p.demand)assert.equal(p.supplied,0);
   if(!p.demand)assert.equal(p.remaining,1);
 }
}
for(const supply of [-1,101,Infinity,NaN])assert.throws(()=>balance(.5,1,1,supply),RangeError);
assert.ok(Math.abs(balance(.5,1,1e-14,3).supplied/1.5e-28-1)<1e-12);
assert.equal(balance(1,100,100,100).remaining,.5);
assert.ok(balance(1,100,100,100).selected>5000);
console.log("Replenishment checks passed");

for(const reserve of [-1,101,Infinity,NaN,"0"])assert.throws(()=>balance(.5,1,1,2,reserve),RangeError);
for(const s of [0,.25,1])for(const r of [0,1,100])for(const k of [0,1,100]){
 const base=balance(s,r,2,k);
 let previous=0;
 for(const cap of [0,1e-18,.1,1,10,100]){
   const p=balance(s,r,2,k,cap);
   assert.ok(p.remaining>=previous-1e-14&&p.remaining<=base.remaining+1e-14);
   previous=p.remaining;
   assert.equal(p.supplied,Math.min(cap,base.supplied));
   assert.ok(Math.abs(p.unused+p.supplied-cap)<1e-12);
   assert.ok(Math.abs(p.selected+p.other+p.remaining+p.unused-1-cap)<1e-11);
   if(cap===0)assert.equal(p.remaining,base.closed);
   if(cap>base.supplied)assert.equal(p.exhausted,null);
   else{
     assert.ok(p.exhausted>=0&&p.exhausted<=2);
     const stop=balance(s,r,p.exhausted,k);
     assert.ok(Math.abs(stop.supplied-cap)<=1e-12*cap);
     assert.ok(Math.abs(stop.remaining*Math.exp(-p.demand*(2-p.exhausted))-p.remaining)<1e-14);
   }
 }
}
const atEnd=balance(.5,1,1,1);
assert.equal(balance(.5,1,1,1,atEnd.supplied).exhausted,1);
console.log("Finite reserve, crossing and conservation checks passed");

// Independent midpoint integration. Only the first two compartments exchange.
const {stageNetwork}=require("../src/stage_network");
const volume=[.2,.3,.5],edges=[[0,1,.4]];
function network(speed,ratio=2){
 return stageNetwork(volume,edges,[0,1,2],1,speed,{index:0,ratio});
}
const contact=network(.7);
const slope=([a,b,c])=>{
 const flux=.7*.4*(a/.2-b/.3);
 return [-flux-2*a,flux-b,-c,2*a,b+c];
};
function integrate(n){
 let state=[...volume,0,0];
 for(let i=0;i<n;i++){
   const first=slope(state);
   const second=slope(state.map((v,j)=>v+first[j]/(2*n)));
   state=state.map((v,j)=>v+second[j]/n);
 }
 return state;
}
const target=[...contact.concentration.map((x,i)=>x*volume[i]),contact.selected,contact.other];
const graphErrors=[100,200,400,800,1600,3200,6400].map(n=>Math.max(...integrate(n).map((x,i)=>Math.abs(x-target[i]))));
assert.ok(graphErrors.slice(1).every((v,i)=>v<.26*graphErrors[i]));
assert.ok(graphErrors.at(-1)<1e-8);
for(const speed of [0,.7,100]){
 const p=network(speed);
 assert.ok(Math.abs(p.concentration[2]-Math.exp(-1))<1e-11);
 assert.ok(Math.abs(p.remaining+p.selected+p.other-1)<1e-12);
 assert.ok(Math.abs(network(speed,1).remaining-Math.exp(-1))<1e-11);
 assert.equal(network(speed,0).selected,0);
}
assert.throws(()=>network(1,-1),RangeError);
assert.throws(()=>stageNetwork(volume,[[0,3,1]],[0],1,1,{index:0,ratio:2}),RangeError);
console.log("Contact midpoint maximum errors",graphErrors);

// Two parts of code 1. Only the first touches code 2.
const {piecePool,pieceStep}=require("../src/stage_network");
const splitGraph={
 codes:[1,1,2],sizes:[2,3,4],regions:[0,1,0],left:[0],right:[2],
 weights:[2],target:1,initial:5,labels:3
};
const split=piecePool(splitGraph,1,.7,2);
const connected=stageNetwork([2,4],[[0,1,2]],[0,1],1,.7,{index:0,ratio:2});
const isolated=Math.exp(-2);
const exactSplit=(2*connected.concentration[0]+3*isolated)/5;
assert.equal(split.count,2);
assert.ok(split.change<=1e-6&&split.residual<1e-12);
assert.ok(Math.abs(split.concentration-exactSplit)<1e-6);
assert.ok(Math.abs(split.remaining-(6*connected.remaining+3*isolated)/9)<1e-6);
assert.ok(Math.abs(split.selected-(6*connected.selected+3*(1-isolated))/9)<1e-6);
const resolved=pieceStep(splitGraph,1,.7,split.steps,null,[2,1],[0,0],true);
assert.ok(Math.abs(resolved.c[1]-isolated)<1e-12);
const merged=stageNetwork([5,4],[[0,1,2]],[0,1],1,.7,{index:0,ratio:2});
assert.ok(Math.abs(merged.concentration[0]-split.concentration)>1e-3);
assert.throws(()=>pieceStep(splitGraph,1,.7,128,null,[2,1],[1,1],true));
console.log("Disconnected uptake",split,"exact concentration",exactSplit);

const {localPoolCloud}=require("../src/specimen3512");
const example={dims:[6,1,1],step:[2,3,4],counts:[1,5],
 surfaces:[null,{pieces:[[0,2,0],[3,3,1]],owners:[3]}],points:[[],[4]]};
const mapped=localPoolCloud(example,1,split);
assert.equal(mapped.resolved,2);
assert.equal(mapped.coverage,1);
assert.equal(mapped.anchors,1);
assert.deepEqual([...mapped.cloud],[3,0,0,1,-5,0,0,0]);
assert.ok(Math.abs(split.local[1]-isolated)<1e-12);
assert.ok(Math.abs(split.local[0]-connected.concentration[0])<1e-6);
const partial=localPoolCloud(example,1,{...split,delta:[1e-6,1.1e-6]});
assert.deepEqual([...partial.cloud],[-5,0,0,0]);
assert.equal(partial.coverage,.4);
assert.equal(partial.resolved,1);
assert.equal(localPoolCloud(example,1,{...split,delta:[1,1]}).cloud.length,0);
assert.throws(()=>localPoolCloud(example,1,{...split,delta:[0,NaN]}));
assert.throws(()=>localPoolCloud({...example,counts:[0,6]},1,split));
assert.throws(()=>localPoolCloud({...example,surfaces:[null,{...example.surfaces[1],owners:[4]}]},1,split));
console.log("Local map ownership, anchors, volume coverage and unresolved pieces passed");

// A small fast compartment can appear stable on two severely under-resolved grids.
const stiff={...splitGraph,sizes:[1,10000,10000],initial:10001,weights:[10000]};
const stiffExact=stageNetwork([1,10000],[[0,1,10000]],[0,1],1,.7,{index:0,ratio:2}).concentration[0];
const before=[64,128].map(n=>pieceStep(stiff,1,.7,n,null,[2,1],[0,0],true).c[0]);
assert.ok(Math.abs(before[1]-before[0])<1e-6&&Math.abs(before[1]-stiffExact)>5e-5);
const guarded=piecePool(stiff,1,.7,2);
assert.equal(guarded.steps,16384);
assert.ok(Math.abs(guarded.local[0]-stiffExact)<1e-6);
assert.ok(guarded.delta[0]>1e-6);
assert.equal(piecePool({...stiff,weights:[100000]},1,.7,2).rateLimited,true);
const small=piecePool({...stiff,weights:[1000]},1,.7,2);
assert.equal(small.baseline.eligible,1);
assert.ok(small.steps>small.baseline.steps&&small.delta.every(x=>x<=1e-6));
console.log("Small compartment and false agreement checks passed");

const {sparsePiecePool}=require("../src/stage_network");
const simultaneous=sparsePiecePool(stiff,1,.7,2);
assert.ok(Math.abs(simultaneous.local[0]-stiffExact)<1e-10);
assert.ok(Math.abs(simultaneous.local[1]-isolated)<1e-10);
assert.ok(simultaneous.delta.every(v=>v<=1e-6));
assert.equal(sparsePiecePool({...stiff,weights:[100000]},1,.7,2).rateLimited,true);
assert.throws(()=>sparsePiecePool({...stiff,regions:[0,1,1]},1,.7,2));
assert.throws(()=>sparsePiecePool({...stiff,initial:1},1,.7,2));
assert.throws(()=>sparsePiecePool(stiff,1,NaN,2));
assert.deepEqual(sparsePiecePool(stiff,0,.7,2).local,[1,1]);
console.log("Simultaneous exchange checks passed");
