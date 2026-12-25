"use strict";
const assert=require("node:assert/strict");
const {stagePairMetrics}=require("../src/contact_stages");
const {stageFaces}=require("../src/stage_faces");
const grid={entries:{2:{name:"A"},5:{name:"B"},8:{name:"C"}}},names=["A","B"],pitch=[3,7,11];
for(let seed=0;seed<12;seed++){
 const dims=[5,7,9],counter=stageFaces(dims,grid.entries);
 const label=(x,y,z)=>[2,5,8,0,2,5][(x*x+3*y+z*(seed+1)+seed)%6];
 let sum=0;
 for(let z=0;z<9;z++){
   const plane=[];
   for(let y=0;y<7;y++)for(let x=0;x<5;x++){
     const v=label(x,y,z);plane.push(v);
     if(x<4&&v+label(x+1,y,z)===7)sum+=77;
     if(y<6&&v+label(x,y+1,z)===7)sum+=33;
     if(z<8&&v+label(x,y,z+1)===7)sum+=21;
   }
   counter.visit(Uint8Array.from(plane),z);
 }
 counter.result();
 for(const pair of [names,["B","A"]])assert.equal(stagePairMetrics(grid,counter.samples,pair,pitch),sum/1e6);
 counter.samples[517].count++;
 assert.throws(()=>stagePairMetrics(grid,counter.samples,names,pitch),/Inconsistent/);
}
assert.equal(stagePairMetrics(grid,{},names,pitch),null);
assert.throws(()=>stagePairMetrics(grid,{},names,[1,0,1]),/Invalid/);
assert.throws(()=>stagePairMetrics(grid,{},["A","D"],pitch),/Unknown/);
console.log("12 direct adjacency checks in both directions and malformed inputs passed");
const {registerPair}=require("../src/contact_stages");
const points={A:[1,3,7],B:[-4,2,6]};
for(let j=0;j<8;j++)points["landmark"+j]=[j%2*30,(j>>1)%2*40,(j>>2)*50];
function specimen(id,fn){
 return {specimen:id,labels:Object.fromEntries(Object.entries(points).map(([k,p])=>[k,{centre:fn(p)}]))};
}
const ref=specimen("CS18-6524",p=>p),rotated=specimen("CS13-836",([x,y,z])=>[20-y,x+7,z-5]);
const fit=()=>registerPair([rotated,ref],names)[0];
const initial=fit();
assert.ok(initial.errors.every(v=>v<1e-8)&&initial.sensitivity<1e-8);
rotated.labels.A.centre[1]+=9;
const changed=fit();
assert.ok(Math.abs(changed.errors[0]-9)<1e-8&&changed.errors[1]<1e-8);
assert.deepEqual(initial.project([10,20,30]),changed.project([10,20,30]));
rotated.labels.landmark0.centre[0]+=15;
assert.ok(fit().sensitivity>1);
for(let i=0;i<8;i++)rotated.labels["landmark"+i].centre=[i,0,0];
assert.throws(fit,/Insufficient spatial extent/);
assert.throws(()=>registerPair([rotated],names),/Missing/);
console.log("Rigid recovery, withheld displacement, landmark sensitivity and degeneracy checked");
const {auditRegistration}=require("../src/contact_stages");
const known=specimen("CS13-836",([x,y,z])=>[20-y,x+7,z-5]);
for(const method of ["rotation","regional","proper"]){
 const result=auditRegistration(known,ref,names,method);
 assert.equal(result.valid,45);
 assert.ok(result.mean<1e-8);
 assert.equal(result.fit.omissions.length,8);
 assert.ok(result.fit.omissions.every(o=>o.shifts.every(v=>v<1e-8)));
}
known.labels.landmark0.centre[0]+=15;
const measured=auditRegistration(known,ref,names,"rotation");
assert.equal(measured.fit.worst.drop,"landmark0");
assert.equal(measured.fit.sensitivity,Math.max(...measured.fit.omissions.flatMap(o=>o.shifts)));
const reverse=auditRegistration(known,ref,["B","A"],"rotation");
assert.equal(reverse.fit.worst.target,measured.fit.worst.target);
assert.deepEqual(reverse.fit.errors,measured.fit.errors.slice().reverse());
assert.ok(Math.abs(reverse.mean-measured.mean)<1e-10);
const missing=auditRegistration(rotated,ref,names,"rotation");
assert.ok(missing.valid<45&&missing.valid>0);
assert.equal(missing.mean,null);
assert.equal(missing.fit,null);
const flat=specimen("CS13-836",p=>p.slice());
for(let j=0;j<7;j++)flat.labels["landmark"+j].centre[2]=0;
const partial=registerPair([flat,ref],names)[0];
assert.equal(partial.sensitivity,null);
assert.equal(partial.worst,null);
assert.equal(partial.omissions.filter(o=>o.shifts===null).length,1);
console.log("All-pair recovery, influential landmark, label order, missing fits and partial omissions checked");
