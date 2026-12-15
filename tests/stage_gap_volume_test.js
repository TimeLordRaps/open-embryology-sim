"use strict";
const assert=require("node:assert/strict");
const {gapRays,gapProjection}=require("../src/stage_gap_volume");
let tested=0;
for(const [w,d,dx,dz] of [[1,1,1,1],[5,9,.25,3],[11,3,7,.5]]){
 for(const angle of [-2.67,-1.29,-.5,.31,.8,1.7,2.84]){
   const pixel=Math.hypot(w*dx,d*dz)/36;
   const rays=gapRays(w,d,dx,dz,angle,pixel,36);
   const c=Math.cos(angle),s=Math.sin(angle);
   rays.forEach((ray,col)=>{
     const u=(col-17.5)*pixel;
     const hits=[];
     for(let x=0;x<w;x++)for(let z=0;z<d;z++){
       const tx=[x,x+1].map(i=>((i-w/2)*dx-c*u)/s);
       const tz=[z,z+1].map(i=>((i-d/2)*dz+s*u)/c);
       const near=Math.max(Math.min(...tx),Math.min(...tz));
       if(near<Math.min(Math.max(...tx),Math.max(...tz)))hits.push({x,z,near});
     }
     hits.sort((a,b)=>a.near-b.near);
     assert.equal(ray.length,hits.length);
     hits.forEach(({x,z,near},i)=>{
       assert.equal(ray[i].x,x);assert.equal(ray[i].z,z);
       assert.ok(Math.abs(ray[i].near-near)<1e-10);
     });
     tested++;
   });
 }
}
const grid=[[1,2,3],[0,7,0],[4,5,6]],refs=[[1,2,3],[0,8,0],[4,5,6]];
const sample=(angle,focus=0)=>gapProjection(grid,refs,3,1,[1,1,1],angle,11,focus).map(f=>f.codes[60]);
assert.deepEqual(sample(0),[2,2,1]);
assert.deepEqual(sample(180),[5,5,1]);
assert.deepEqual(sample(90),[7,8,1]);
assert.deepEqual(sample(0,7),[7,0,1]);
assert.deepEqual(sample(0,2),[2,2,0]);
assert.deepEqual(sample(0,9),[0,0,0]);
assert.throws(()=>gapProjection(grid,refs,3,1,[1,1,0],0,11));
assert.throws(()=>gapProjection(grid,refs.slice(1),3,1,[1,1,1],0,11));
console.log("PASS",tested,"rays, opposite views, occlusion, filter, invalid spacing and missing data");
