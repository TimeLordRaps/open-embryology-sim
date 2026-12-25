"use strict";
const assert=require("node:assert/strict");
const {stageFaces}=require("../src/stage_faces");
const {stageNetwork}=require("../src/stage_network");
const {gapGeometry}=require("../src/stage_gap");
const {gapNetworks,gapEvolution}=require("../src/stage_gap_network");
const entries={7:{name:"B"},2:{name:"A"},1:{name:"Z"}},ids=[2,7,1];
const dims=[5,4,8],pitch=[2,5,7],cells=160;
const planes=Array.from({length:8},(_,z)=>Uint8Array.from({length:20},(_,i)=>
 [0,1,2,7,255,2,1,7,3,0,1][(i*i+3*i*z+z)%11]));
function scan(layers){
 const grid=stageFaces(dims,entries);
 layers.forEach((p,z)=>grid.visit(p,z));
 const labels={};
 for(const id of ids)labels[entries[id].name]={count:layers.reduce((s,p)=>s+p.filter(x=>x===id).length,0)};
 return {labels,faces:grid.result(),samples:grid.samples,replacement:grid.replacement};
}
const original=scan(planes);
function geometry(layers){
 const {labels,faces}=scan(layers);
 const volume=ids.map(id=>labels[entries[id].name].count/cells);
 const area=ids.map(a=>ids.map(b=>(faces[a]?.[b]??[0,0,0]).reduce((s,v,k)=>s+v/pitch[k],0)*
   Math.cbrt(70/(cells*cells))));
 return {volume,area};
}
// Explicit midpoint integration of pairwise fluxes with no matrix exponential.
function integrate({volume,area},steps){
 let m=[1,0,0];
 const slope=q=>q.map((v,i)=>q.reduce((s,u,j)=>s+area[i][j]*(u/volume[j]-v/volume[i]),0));
 const h=.03/steps;
 for(let j=0;j<steps;j++){
   const a=slope(m),b=slope(m.map((x,i)=>x+h*a[i]/2));
   m=m.map((x,i)=>x+h*b[i]);
 }
 return m;
}
let count=0,coarse=0,fine=0;
for(let n=1;n<=6;n++)for(let z=1;z+n<8;z++)for(const rule of ["left","right","nearest"]){
 const rebuilt=planes.slice();
 for(let j=z;j<z+n;j++)rebuilt[j]=planes[rule==="left"||rule==="nearest"&&j-z+1<=z+n-j?z-1:z+n];
 const experiment=gapGeometry({dims,entries},original,z,n,rule,planes[z-1],planes[z+n]);
 const net=gapNetworks({dims,entries},original,experiment,planes.slice(z,z+n),rebuilt.slice(z,z+n),pitch);
 const result=gapEvolution(net,0,.3,.1,stageNetwork);
 for(const [i,layers] of [planes,rebuilt].entries()){
   const ref=geometry(layers);
   assert.deepEqual(net.networks[i].volumes,ref.volume);
   assert.ok(result[i].residual<=1e-12);
   const error=steps=>Math.max(...integrate(ref,steps).map((x,j)=>Math.abs(x-result[i].mass[j])));
   coarse=Math.max(coarse,error(32));fine=Math.max(fine,error(256));count++;
 }
}
assert.ok(fine<1e-6&&fine<coarse/50);
assert.equal(gapEvolution({lost:["A"]},0,1,1,stageNetwork),null);
console.log("PASS paired networks",count,"maximum mass errors at 32 and 256 steps",coarse,fine);
