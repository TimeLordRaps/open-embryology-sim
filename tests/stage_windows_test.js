"use strict";
const assert=require("node:assert/strict");
const {sourceWindows}=require("../src/stage_windows");
function check(dims,points,radius){
 const [w,h,d]=dims,extent=[w*.5,h*2,d*3];
 const data=Uint8Array.from({length:w*h*d},(_,i)=>Math.floor(i/3)%4);
 const tissues=[1,2,3].map(code=>{
   const blocks=[];
   let used=0;
   for(let i=0;i<data.length;){
     if(data[i]!==code){i++;continue}
     const start=i;
     while(data[i]===code)i++;
     if(used%65536===0)blocks.push(new Uint32Array(65536));
     blocks.at(-1).set([start,i-start],used%65536);
     used+=2;
   }
   return {code:String(code),runs:{blocks,used}};
 });
 const plane={section:{dims,extent},tissues};
 for(const grid of points){
   const windows=sourceWindows(plane,grid,radius);
   assert.deepEqual(windows.map(({a,b,c})=>[a,b,c]),[[0,1,2],[0,2,1],[1,2,0]]);
   for(const {a,b,side,values,width,height} of windows){
     assert.equal(width,side*[.5,2,3][a]);
     assert.equal(height,side*[.5,2,3][b]);
     for(let i=0;i<side*side;i++){
       const p=grid.slice();
       p[a]+=i%side-radius;p[b]+=Math.floor(i/side)-radius;
       const outside=p.some((v,j)=>v<0||v>=dims[j]);
       assert.equal(values[i],outside?-1:data[p[0]+w*(p[1]+h*p[2])]);
     }
   }
 }
 assert.throws(()=>sourceWindows(plane,[-1,0,0]));
 assert.throws(()=>sourceWindows({...plane,tissues:[...tissues,tissues[0]]},[3,0,0]),/Overlapping/);
}
check([7,5,3],Array.from({length:105},(_,i)=>[i%7,Math.floor(i/7)%5,Math.floor(i/35)]),4);
check([107,101,93],[[53,50,46],[106,100,92],[0,0,0]],40);
console.log("PASS three-axis windows against dense volumes, anisotropic scale, block boundaries, clipping and conflicts");

const {windowOffset}=require("../src/stage_windows");
for(const pitch of [6,4.73,2.11,1.25,.75]){
 const raster=new Map();
 for(let cell=-40;cell<=40;cell++){
   const start=Math.round((cell-.5)*pitch),end=Math.round((cell+.5)*pitch);
   for(let pixel=start;pixel<end;pixel++)raster.set(pixel,cell);
 }
 for(let pixel=-250;pixel<=250;pixel++){
   for(const fraction of [0,.01,.999])
     assert.equal(windowOffset(pixel+fraction,pitch,81),raster.get(pixel)??null);
 }
}
assert.equal(windowOffset(NaN,6,81),null);
assert.equal(windowOffset(0,0,81),null);
console.log("PASS rounded cell boundaries, fractional clicks and empty margins");
