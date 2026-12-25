"use strict";
// Independent streaming check for the three additional pinned grids.
// The largest lattice exceeds a signed 32-bit count. Only a single plane is allocated.
function stageDigest(data,[w,h,d]){
 if(![w,h,d].every(n=>Number.isInteger(n)&&n>=1&&n<=4096)||w*h*d>2**32)throw Error("Grid size");
 const plane=Buffer.alloc(w*h),hash=require("node:crypto").createHash("sha256");
 let cursor=0,z=0,i=0;
 while(i<data.length-1){
   const flag=data[i++],literal=flag&128;
   let n=flag&127;
   if(!n||i+(literal?n:1)>=data.length)throw Error("Invalid run");
   const value=literal?0:data[i++];
   while(n){
     if(z>=d)throw Error("Overflow");
     const count=Math.min(n,plane.length-cursor);
     if(literal){data.copy(plane,cursor,i,i+count);i+=count}
     else plane.fill(value,cursor,cursor+count);
     n-=count;cursor+=count;
     if(cursor===plane.length){hash.update(plane);cursor=0;z++}
   }
 }
 if(data[i]!==0||z!==d||cursor!==0)throw Error("Incomplete stream");
 return hash.digest("hex");
}
module.exports={stageDigest};
if(require.main===module)console.log(stageDigest(require("fs").readFileSync(0),JSON.parse(process.argv[2])));
