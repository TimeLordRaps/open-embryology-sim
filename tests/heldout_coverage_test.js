"use strict";
const assert=require("node:assert/strict");
const {centroids,heldOutCoverage}=require("../src/landmark");
const names=["target","left","top","front","back"];
const points=[[2,1,3],[1,1,1],[1,5,1],[6,2,1],[1,1,6]];
function volume(points){
 const raw=new Uint8Array(512),counts=new Uint32Array(256),dims=[8,8,8],steps=[1,1,1];
 const ids=new Map(names.map((name,i)=>[name,i+1]));
 points.forEach(([x,y,z],i)=>{raw[x+8*(y+8*z)]=i+1;counts[i+1]++});
 return {raw,counts,dims,steps,spacing:steps,ids,centers:centroids(raw,dims,steps,counts)};
}
const a=volume(points),b=volume(points.map(([x,y,z])=>[7-y,x,z]));
const check=(u,v)=>heldOutCoverage([u,v],names).get("target");
const r=check(a,b);
assert.equal(r.status,"MEASURED");
for(const row of [r.forward,r.reverse])assert.deepEqual(row,{total:1,hits:1,outside:0,unrotated:0,unrotatedOutside:0});
b.centers[1]=[300,400,500];
assert.deepEqual(check(a,b),r);
const moved=volume(points.map(([x,y,z],i)=>i?[7-y,x,z]:[7,7,7]));
assert.equal(check(a,moved).forward.hits,0);
assert.equal(check(a,{...b,spacing:null}).status,"UNKNOWN");
const line=volume(points.map((_,i)=>[i,0,0]));
assert.equal(check(line,b).status,"UNKNOWN");
assert.equal(heldOutCoverage([a,b],names.slice(0,3)).get("target").status,"UNKNOWN");
const shift=volume(points.map(([x,y,z],i)=>i?[x+1,y,z]:[0,0,0]));
const edge=volume(points.map((p,i)=>i?p:[7,7,7]));
assert.equal(check(edge,shift).forward.outside,1);
assert.equal(check(edge,shift).reverse.outside,1);
console.log("PASS rotation, held-out center exclusion, displacement, missing spacing, degeneracy and outside counts");
// The withheld point follows a known stretch and shear of an independent tetrahedron.
const tetra=[[1,1,1],[0,0,0],[3,0,0],[0,3,0],[0,0,3]];
const stretch=check(volume(tetra),volume(tetra.map(([x,y,z])=>[2*x+y,y,z])));
assert.equal(stretch.affine.forward.hits,1);
assert.equal(stretch.affine.reverse.hits,1);
const flat=volume([[1,1,1],[0,0,0],[3,0,0],[0,3,0],[3,3,0]]);
const planar=check(flat,flat);
assert.equal(planar.status,"MEASURED");
assert.equal(planar.affine.forward.status,"UNKNOWN");
assert.equal(planar.affine.forward.hits,undefined);
const mirrored=check(volume(tetra),volume(tetra.map(([x,y,z])=>[7-x,y,z])));
assert.equal(mirrored.affine.forward.status,"UNKNOWN");
assert.equal(mirrored.affine.reverse.status,"UNKNOWN");
assert.equal(check(edge,shift).affine.forward.outside,1);
assert.equal(check(edge,shift).affine.reverse.outside,1);
console.log("PASS affine stretch, shear, coplanarity, reflection and outside counts");
const {localLandmarkField}=require("../src/landmark");
const identity={normalize:p=>p,rotate:p=>p};
const field=localLandmarkField([[[0,0,0],[2,0,0]],[[8,0,0],[-6,0,0]]],[identity,identity]);
assert.ok(field.gain>0&&field.gain<1&&field.bound<=.750000000001);
function displacement(x,y,z){
 const out=[];
 field.correction(x,y,z,out);
 return out;
}
assert.deepEqual(displacement(1,0,0),[0,0,0]);
assert.deepEqual(displacement(0,0,2),[0,0,0]);
assert.ok(displacement(0,0,0)[0]>0&&displacement(2,0,0)[0]<0);
for(let k=-200;k<400;k++){
 const x=k/100,y=Math.sin(x),z=.1*Math.cos(x);
 const p=displacement(x,y,z),q=displacement(x+.01,y+.02,z-.01);
 assert.ok(Math.hypot(...q.map((v,i)=>v-p[i]))<=field.bound*Math.sqrt(.0006)+1e-14);
}
for(const row of [r.local.forward,r.local.reverse]){
 assert.equal(row.hits,1);
 assert.equal(row.outside,0);
}
assert.equal(check(edge,shift).local.forward.outside,1);
assert.throws(()=>localLandmarkField([[[1,2,3]],[[Infinity,2,3]]],[identity,identity]));
console.log("PASS compact support, displacement bound, rigid control, outside and invalid field");
for(const radius of [.5,1,2]){
 const variant=localLandmarkField([[[0,0,0]],[[9,0,0]]],[identity,identity],radius);
 assert.ok(Math.abs(variant.bound-.75)<1e-14);
 const at=x=>{const out=[];variant.correction(x,0,0,out);return out[0]};
 assert.equal(at(radius),0);
 assert.equal(at(2*radius),0);
 assert.ok(Math.abs(at(radius/2)-.5625*at(0))<1e-14);
 const x=radius/Math.sqrt(3),h=1e-6;
 assert.ok(Math.abs((at(x-h)-at(x+h))/(2*h)-.75)<1e-8);
}
for(const invalid of [0,-1,Infinity,NaN,null,"1",3])
 assert.throws(()=>localLandmarkField([[],[]],[identity,identity],invalid));
console.log("PASS three radii, boundary support, maximum slope and invalid inputs");

const {destinations}=require("../src/intermediate");
function verifyProjection(source,target,expected){
 const traced=heldOutCoverage([source,target],names,true).get("target");
 for(const record of [traced.forward,traced.local.forward])
   assert.deepEqual(destinations(record,1,1),expected);
}
verifyProjection(a,b,[0,0,0]);
verifyProjection(edge,shift,[1,0,0]);
verifyProjection(a,moved,[0,1,0]);
const distractor=volume(points.map(([x,y,z],i)=>i?[7-y,x,z]:[7,7,7]));
distractor.raw[6+8*(2+8*3)]=99;
distractor.counts[99]++;
verifyProjection(a,distractor,[0,0,1]);
assert.throws(()=>destinations({destinations:new Uint32Array(256),outside:0,hits:1},1,1));
assert.throws(()=>destinations({destinations:new Uint32Array(256),outside:0,hits:0},1,1));
console.log("PASS projection hits, outside, zero, distractor and count mismatch");
