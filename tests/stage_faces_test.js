"use strict";
const assert=require("node:assert/strict");
const {stageFaces,faceArea}=require("../src/stage_faces");
for(const dims of [[1,1,1],[1,3,5],[7,1,4],[5,4,1],[9,8,7]]){
 const [w,h,d]=dims,grid=Uint8Array.from({length:w*h*d},(_,i)=>[0,1,1,255,3,2,2][(i*i+3*i+Math.floor(i/4))%7]);
 const calc=stageFaces(dims),plane=new Uint8Array(w*h),expected={};
 for(let z=0;z<d;z++){
   plane.set(grid.subarray(z*w*h,(z+1)*w*h));calc.visit(plane,z);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const p=x+y*w+z*w*h,a=grid[p];
     for(let k=0;k<3;k++)for(const sign of [-1,1]){
       const q=[x,y,z][k]+sign;
       const b=q<0||q>=dims[k]?256:grid[p+sign*[1,w,w*h][k]];
       if(a!==b)((expected[a]??={})[b]??=[0,0,0])[k]++;
     }
   }
 }
 assert.deepEqual(calc.result(),expected);
}
assert.equal(faceArea([2,2,2],[1,1,1],[2,3,5]),62);
assert.equal(faceArea([1,0,0],[2,3,4],[4,9,20]),15);
assert.throws(()=>stageFaces([1,1,1]).result());
console.log("PASS six-neighbour oracle, axis weights, zero, boundary, reused planes");
for(let k=0;k<3;k++){
 const dims=[1,1,1];dims[k]=2;
 const calc=stageFaces(dims,{1:{}});
 if(k===2){calc.visit([2],0);calc.visit([1],1)}
 else calc.visit([2,1],0);
 assert.deepEqual(calc.samples[258].points,[.5,.5,.5]);
 assert.equal(calc.samples[258].count,1);
}
function fixture(){
 const c=stageFaces([100,100,2],{1:{}});
 for(let z=0;z<2;z++)c.visit(Uint8Array.from({length:10000},(_,i)=>i%2+1),z);
 assert.deepEqual(c.result()[1][2],[19800,0,0]);
 return c.samples[258];
}
const sample=fixture();
assert.deepEqual(sample,fixture());
assert.equal(sample.count,19800);
assert.equal(sample.points.length,6144);
const distinct=new Set();
for(let i=0;i<6144;i+=3){
 const [x,y,z]=sample.points.slice(i,i+3);
 assert(Math.abs(x*100-Math.round(x*100))<1e-10&&x>0&&x<1);
 assert(Math.abs(y*100%1-.5)<1e-10);
 assert([.25,.75].includes(z));
 distinct.add([x,y,z].join(","));
}
assert.equal(distinct.size,2048);
console.log("PASS axis centres, reservoir size, uniqueness and deterministic replay");
const {interfaceShape}=require("../src/stage_faces");
const close=(x,y)=>assert(Math.abs(x-y)<1e-10,[x,y]);
const large=interfaceShape(sample,[19800,0,0],[100,100,2],[100,100,2]);
large.centre.forEach((x,i)=>close(x,[50,50,1][i]));
close(large.radius**2,(99**2-1+100**2+2**2)/12);
// One corner cell with three internal rectangular faces. Integrate by
// two-point Gaussian quadrature in both tangent directions.
const corner=stageFaces([2,2,2],{1:{}});
corner.visit([1,2,2,2],0);corner.visit([2,2,2,2],1);
const item=corner.samples[258],pitch=[2,3,5];
const shape=interfaceShape(item,[1,1,1],[2,2,2],[4,6,10]);
const points=[];
for(let k=0;k<3;k++)for(const a of [-1,1])for(const b of [-1,1]){
 const p=pitch.slice(),u=(k+1)%3,v=(k+2)%3;
 p[u]*=.5+a/Math.sqrt(12);p[v]*=.5+b/Math.sqrt(12);
 points.push([p,pitch[u]*pitch[v]/4]);
}
close(shape.area,31);
const mean=pitch.map((_,i)=>points.reduce((s,[p,w])=>s+w*p[i],0)/31);
mean.forEach((x,i)=>close(x,shape.centre[i]));
close(shape.radius**2,points.reduce((s,[p,w])=>s+w*Math.hypot(...p.map((x,i)=>x-mean[i]))**2,0)/31);
assert.throws(()=>interfaceShape(item,[0,1,1],[2,2,2],[4,6,10]));
assert.throws(()=>interfaceShape(item,[1,1,1],[2,2,2],[0,6,10]));
console.log("PASS full-grid moments beyond sample cap, anisotropic quadrature, invalid counts and spacing");
const {contactPlane}=require("../src/stage_faces");
{
 const dims=[3,2,2],counter=stageFaces(dims,{1:{},2:{}});
 const first=Uint8Array.of(1,2,0,2,1,2),last=Uint8Array.of(2,1,2,1,2,0);
 counter.visit(first,0);counter.visit(last,1);
 const sample=counter.samples[258];
 assert.deepEqual([...sample.profile],[3,2,0,3,2,4]);
 const p=contactPlane(first,null,3,1,2),q=contactPlane(last,first,3,2,1);
 assert.deepEqual(p.counts,[3,2,0]);
 assert.deepEqual(q.counts,[3,2,4]);
 assert.deepEqual([...p.marks],[0,1,0,1,1,1]);
 assert.deepEqual([...q.marks],[2,3,1,3,3,0]);
 assert.throws(()=>contactPlane(first,last,4,1,2));
 assert.throws(()=>contactPlane(first,last,3,1,1));
 assert.throws(()=>contactPlane(first,last.slice(1),3,1,2));
}
{
 const counter=stageFaces([5000,1,1],{1:{},2:{}});
 counter.visit(Uint8Array.from({length:5000},(_,j)=>1+j%2),0);
 assert.equal(counter.samples[258].points.length,3*2048);
 assert.deepEqual([...counter.samples[258].profile],[4999,0,0]);
}
console.log("PASS contact planes, combined markers, reversed labels and uncapped face profile");
const {sectionSensitivity}=require("../src/stage_faces");
{
 const dims=[7,5,9],extent=[3,8,19],n=dims[0]*dims[1];
 const layers=Array.from({length:dims[2]},(_,z)=>Uint8Array.from({length:n},(_,i)=>
   [1,2,0,2,1,3,1][(i*13+z*z+(i%3)*z)%7]));
 const full=stageFaces(dims,{1:{},2:{}});
 layers.forEach((layer,z)=>full.visit(layer,z));
 const totals=full.result()[1][2],item=full.samples[258];
 const test=sectionSensitivity(item.profile,item.bridges,totals,dims,extent);
 const recount=planes=>{
   const grid=Uint8Array.from(planes.flatMap(p=>Array.from(p)));
   let area=0;
   for(let i=0;i<grid.length;i++){
     if(grid[i]!==1)continue;
     const coords=[i%dims[0],Math.floor(i/dims[0])%dims[1],Math.floor(i/n)];
     for(let k=0;k<3;k++)for(const sign of [-1,1]){
       if(coords[k]+sign<0||coords[k]+sign>=dims[k])continue;
       if(grid[i+sign*[1,dims[0],n][k]]!==2)continue;
       const j=(k+1)%3,l=(k+2)%3;
       area+=extent[j]*extent[l]/(dims[j]*dims[l]);
     }
   }
   return area;
 };
 const initial=recount(layers);
 let peak=0;
 for(let z=1;z<layers.length-1;z++)for(const side of [0,1]){
   const copy=layers.slice();copy[z]=layers[z+2*side-1].slice();
   const actual=recount(copy)/initial-1;
   assert.ok(Math.abs(actual-test.changes[z][side])<1e-13);
   peak=Math.max(peak,Math.abs(actual));
 }
 assert.ok(Math.abs(Math.abs(test.worst.change)-peak)<1e-13);
 assert.equal(test.changes[0],null);assert.equal(test.changes.at(-1),null);
 assert.throws(()=>sectionSensitivity(item.profile,null,totals,dims,extent));
 assert.throws(()=>sectionSensitivity(item.profile,item.bridges,[0,0,0],dims,extent));
 assert.equal(recount(layers),initial);
}
console.log("PASS missing sections against fully rebuilt anisotropic grids");
