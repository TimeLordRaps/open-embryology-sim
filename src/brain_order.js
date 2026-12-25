"use strict";
// Recheck every agreed edit from the original. Intersecting final masks
// directly could destroy connections needed by the accepted changes.
function agreedBrainEdits(original,a,b,width=brainGrid().width,height=brainGrid().height){
 if(a.length!==original.length||b.length!==original.length)throw RangeError("Grid mismatch");
 const candidate=original.slice();
 for(let i=0;i<a.length;i++)if(a[i]===b[i])candidate[i]=a[i];
 return constrainBrainMap(original,candidate,width,height,true);
}
function orderSensitivity(a,b,target,code){
 const {size,depth,plane}=brainGrid();
 if(![a,b,target].every(v=>v instanceof Uint8Array&&v.length===size)||
    !Number.isInteger(code)||code<0||code>9)throw RangeError("Invalid selection");
 const sections=new Uint32Array(depth);
 let first=0,second=0,union=0;
 for(let i=0;i<a.length;i++){
   const x=code?a[i]===code:a[i]!==0,y=code?b[i]===code:b[i]!==0;
   if(x||y)union++;
   if(x===y)continue;
   sections[Math.floor(i/plane)]++;
   if(x===(code?target[i]===code:target[i]!==0))first++;else second++;
 }
 return {first,second,union,sections,peak:sections.indexOf(Math.max(...sections))};
}
function orderSlice(canvas,a,b,target,code,z){
 const {width,height,plane}=brainGrid();
 const ctx=canvas.getContext("2d"),image=ctx.createImageData(width,height);
 for(let i=0;i<plane;i++){
   const j=i+z*plane,x=code?a[j]===code:a[j]!==0,y=code?b[j]===code:b[j]!==0;
   const ref=code?target[j]===code:target[j]!==0;
   const color=x!==y?(x===ref?[255,173,76,255]:[66,222,208,255]):ref?[72,94,108,255]:null;
   if(color)image.data.set(color,4*(plane-1-i));
 }
 ctx.putImageData(image,0,0);
}
