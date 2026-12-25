"use strict";
const assert=require("node:assert/strict");
const {stageExchange}=require("../src/stage_exchange");
const base={counts:[7,23],gridCells:100,area:2,boxVolume:8};
const close=(a,b)=>assert(Math.abs(a-b)<1e-11,[a,b]);
for(const counts of [[7,23],[23,7],[15,15]]){
 const config={...base,counts};
 const [a,b]=counts.map(n=>n/100);
 const result=stageExchange(config,.75,.2);
 // Independent midpoint integration of the two mass balances.
 let x=a,y=0;
 const dt=.75/100000;
 for(let n=0;n<100000;n++){
   const half=.5*dt*.1*(x/a-y/b);
   const flux=dt*.1*((x-half)/a-(y+half)/b);
   x-=flux;y+=flux;
 }
 close(result.target,x/a);close(result.neighbour,y/b);
 close(result.transferred,y/a);close(result.retained+result.transferred,1);
 close(stageExchange({...config,area:18,boxVolume:216},.75,.2).target,result.target);
 const end=stageExchange(config,1e6,1);
 close(end.target,a/(a+b));close(end.neighbour,end.target);
}
for(const s of [stageExchange(base,0,1),stageExchange(base,1,0),stageExchange({...base,area:0},1,1)])
 assert(s.transferred===0&&s.target===1&&s.neighbour===0);
for(const counts of [[1,1500000000],[1500000000,1]]){
 const r=stageExchange({...base,gridCells:1600000000,counts},2,1);
 assert(r.residual<1e-12&&r.target>=0&&r.neighbour>=0);
}
assert.throws(()=>stageExchange({...base,counts:[0,1]},1,1));
assert.throws(()=>stageExchange(base,-1,1));
assert.throws(()=>stageExchange({...base,boxVolume:NaN},1,1));
console.log("PASS midpoint integration, equilibrium, scaling, zero flux, extreme volume ratios, invalid inputs");

const {specimenPair}=require("../src/stage_exchange");
const {boundaryRows}=require("../src/sequence_surface");
let seed=104;
for(let trial=0;trial<64;trial++){
 const dims=[7,5,4],step=[2,3,7],counts=[0,0,0,0];
 const cells=Array.from({length:140},()=>((seed=Math.imul(seed,1664525)+1013904223)>>>30));
 for(const id of cells)counts[id]++;
 const rows=boundaryRows(dims,counts,1),expected=counts.map(()=>({}));
 for(let i=0;i<cells.length;i++){
   const a=cells[i];rows.push(a,1);
   if(!a)continue;
   for(const [axis,jump] of [1,7,35].entries()){
     if(Math.floor(i/jump)%dims[axis]===0)continue;
     const b=cells[i-jump];
     if(!b||a===b)continue;
     (expected[a][b]??=[0,0,0])[axis]++;
     (expected[b][a]??=[0,0,0])[axis]++;
   }
 }
 const surfaces=rows.result(),model={dims,step,counts,surfaces};
 assert.deepEqual(surfaces.map(s=>s.contacts),expected);
 for(const a of [1,2,3])for(const key of Object.keys(expected[a])){
   const b=+key,[x,y,z]=expected[a][b],pair=specimenPair(model,a,b);
   assert.equal(pair.area,21*x+14*y+6*z);
   assert.equal(pair.boxVolume,140*42);
   assert.equal(pair.faces,x+y+z);
   const result=stageExchange(pair,.4,.2);
   close(result.retained+result.transferred,1);
   close(result.transferred,stageExchange(specimenPair({...model,step:[20,30,70]},a,b),.4,.2).transferred);
 }
 assert.throws(()=>specimenPair(model,1,0));
 assert.throws(()=>specimenPair(model,1,1));
}
const diagonal=boundaryRows([2,2,1],[2,1,1]);
diagonal.push(1,1);diagonal.push(0,2);diagonal.push(2,1);
assert.deepEqual(diagonal.result()[1].contacts,{});
console.log("64 independent grid comparisons, unequal spacing, scale invariance and diagonal exclusion passed");
