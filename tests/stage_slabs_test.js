"use strict";
const assert=require("node:assert/strict");
const {stageFaces,faceArea}=require("../src/stage_faces");
const {sectionNetwork}=require("../src/stage_slabs");
const {stageNetwork}=require("../src/stage_network");
for(const depth of [2,3,7,11]){
 const dims=[5,4,depth],entries={1:{name:"a"},2:{name:"b"}};
 const scan=stageFaces(dims,entries);
 const grid=Uint8Array.from({length:20*depth},(_,i)=>i%11===0?3:i%7===0?0:i%5<2?1:2);
 const labels={a:{count:0,points:[]},b:{count:0,points:[]}};
 const base={keys:["a","b"],clouds:[[],[]]};
 const links={};
 for(let z=0;z<depth;z++)scan.visit(grid.slice(z*20,z*20+20),z);
 const band=q=>Math.floor(3*Math.floor(q/20)/depth);
 for(let q=0;q<grid.length;q++){
   const code=grid[q];
   if(!entries[code])continue;
   const item=labels[entries[code].name];
   item.count++;item.points.push(0,0,(Math.floor(q/20)+.5)/depth);
   base.clouds[code-1].push(q);
   for(let k=0;k<3;k++){
     const stride=[1,5,20][k],r=q+stride;
     if(Math.floor(q/stride)%dims[k]===dims[k]-1||!entries[grid[r]])continue;
     const a=band(q)*256+code,b=band(r)*256+grid[r];
     if(a!==b)(links[[a,b].sort((x,y)=>x-y).join("/")]??=[0,0,0])[k]++;
   }
 }
 assert.deepEqual(scan.parts.links,links);
 const net=sectionNetwork(scan.parts,{entries,dims},labels,[1,1,1],base,"a",faceArea);
 net.clouds.forEach((points,i)=>points.forEach(q=>assert(net.keys[i].endsWith(String(band(q)+1)))));
 const initial=stageNetwork(net.volumes,net.edges,net.source,0,1);
 initial.concentration.forEach((v,i)=>assert.equal(v,Number(net.source.includes(i))));
 const final=stageNetwork(net.volumes,net.edges,net.source,1000,1);
 const expected=labels.a.count/(labels.a.count+labels.b.count);
 final.concentration.forEach(v=>assert(Math.abs(v-expected)<1e-10));
}
assert.throws(()=>stageNetwork([1,2],[],[0,0],1,1));
console.log("PASS direct face enumeration, uneven bands, excluded codes, cloud assignment, initial and equilibrium states");
const {bandExchange}=require("../src/stage_slabs");
const net={codes:[1,1,2,2],volumes:[1,3,2,2],source:[0,1],edges:[[0,1,2],[2,3,3],[0,2,1],[1,3,2]]};
const trial=(g,t,r,k)=>bandExchange(g,t,r,k,stageNetwork);
const linked=trial(net,1,.2,.2);
const original=stageNetwork(net.volumes,net.edges,net.source,1,.2);
linked.mass.forEach((m,i)=>assert(Math.abs(m-original.mass[i])<1e-12));
assert.equal(linked.split,0);
assert(Math.abs(linked.outside-.5*(1-Math.exp(-.3)))<1e-12);
const fast=trial(net,1,.2,1e5);
assert(fast.maxGap<1e-6&&fast.maxGap<linked.maxGap);
const split={...net,edges:[[2,3,3],[0,2,1]]};
const isolated=trial(split,1,.2,1e5);
assert.equal(isolated.split,1);
assert.equal(isolated.concentration[1],1);
assert(Math.abs(isolated.outside-.2*(1-Math.exp(-.25)))<1e-12);
assert.deepEqual(trial(net,2,0,1).concentration.map(x=>Math.round(x)),[1,1,0,0]);
assert.throws(()=>trial(net,1,1,-1));
console.log("PASS linked replay, parallel contacts, split group, fast limit and closed exterior");
