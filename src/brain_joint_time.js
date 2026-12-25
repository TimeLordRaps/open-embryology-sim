"use strict";
// Shortest face path to a different code in the grid. A shortest path can
// be ordered by axis until the first differing cell, so two sweeps suffice.
function labelDepth(a,w,h){
 const n=a.length,s=w*h,d=new Uint16Array(n);
 d.fill(65535);
 for(let i=0;i<n;i++){
   const c=a[i];
   if(c>9)throw RangeError("Invalid atlas code");
   if(i%w)d[i]=Math.min(d[i],c===a[i-1]?d[i-1]+1:1);
   if(i%s>=w)d[i]=Math.min(d[i],c===a[i-w]?d[i-w]+1:1);
   if(i>=s)d[i]=Math.min(d[i],c===a[i-s]?d[i-s]+1:1);
 }
 for(let i=n-1;i>=0;i--){
   const c=a[i];
   if(i%w<w-1)d[i]=Math.min(d[i],c===a[i+1]?d[i+1]+1:1);
   if(i%s<s-w)d[i]=Math.min(d[i],c===a[i+w]?d[i+w]+1:1);
   if(i<n-s)d[i]=Math.min(d[i],c===a[i+s]?d[i+s]+1:1);
 }
 return d;
}
function jointAtlasTime(a,b,w=brainGrid().width,h=brainGrid().height){
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==b.length||
    ![w,h,a.length/(w*h)].every(x=>Number.isInteger(x)&&x>=3&&x<=256))throw RangeError("Invalid grid");
 const left=labelDepth(a,w,h),right=labelDepth(b,w,h);
 if(left[0]===65535||right[0]===65535)return null;
 let cache;
 return (tick,steps,later=false)=>{
   if(!Number.isInteger(tick)||!Number.isInteger(steps)||steps<1||steps>40||tick<0||tick>steps)
     throw RangeError("Invalid time");
   if(cache&&cache.tick===tick&&cache.steps===steps&&cache.later===later)return cache;
   const proposal=a.slice();
   let tied=0;
   for(let i=0;i<a.length;i++){
     if(a[i]===b[i])continue;
     const delta=tick*right[i]-(steps-tick)*left[i];
     if(!delta)tied++;
     if(delta>0||(!delta&&later))proposal[i]=b[i];
   }
   const endpoint=tick===0||tick===steps;
   const result=endpoint?{data:proposal,changed:0,requested:0}:constrainBrainMap(a,proposal,w,h,true);
   const counts=new Uint32Array(10);
   for(const c of result.data)counts[c]++;
   cache={...result,counts,tied,tick,steps,later,endpoint};
   return cache;
 };
}

