"use strict";
// A componentwise maximum pitch upper-bounds distance for each scenario.
// Retire covered faces permanently and scan only remaining gaps.
function extendCoverage(locations,dims,pitches,training,limit=8192){
 const [w,h,d]=dims;
 if(![w,h,d].every(n=>Number.isSafeInteger(n)&&n>0)||!locations.length||
    !Number.isInteger(limit)||limit<0||limit>8192||!training.length||
    new Set(training).size!==training.length)throw RangeError("Invalid coverage inputs");
 const scales=["centres","edges","table"].map(k=>pitches[k]);
 if(scales.some(v=>v?.length!==3||!v.every(x=>Number.isFinite(x)&&x>0)))
   throw RangeError("Invalid spacing");
 const pitch=dims.map((_,i)=>Math.max(...scales.map(s=>s[i])));
 const n=locations.length,open=new Uint32Array(n),nearest=new Float64Array(n).fill(Infinity);
 const x=new Float64Array(n),y=new Float64Array(n),z=new Float64Array(n);
 for(let i=0;i<n;i++){
   const a=locations[i],axis=a%3,p=Math.floor(a/3);
   if(!Number.isSafeInteger(a)||a<0||p>=w*h*d)throw RangeError("Invalid face");
   x[i]=p%w-(axis===0?0.5:0);
   y[i]=Math.floor(p/w)%h-(axis===1?0.5:0);
   z[i]=Math.floor(p/(w*h))-(axis===2?0.5:0);
   if([x[i],y[i],z[i]][axis]<0)throw RangeError("Invalid neighbour");
   open[i]=i;
 }
 let count=n,next=-1;
 function add(face){
   if(!Number.isInteger(face)||face<1||face>n)throw RangeError("Invalid site");
   const j=face-1;
   let remaining=0,worst=-1;
   for(let k=0;k<count;k++){
     const i=open[k],a=(x[i]-x[j])*pitch[0],b=(y[i]-y[j])*pitch[1],c=(z[i]-z[j])*pitch[2];
     const squared=Math.min(nearest[i],a*a+b*b+c*c);
     if(squared<=62500)continue;
     nearest[i]=squared;open[remaining++]=i;
     if(squared>worst){worst=squared;next=i+1}
   }
   count=remaining;
 }
 training.forEach(add);
 const before=count,faces=[];
 while(count&&faces.length<limit){faces.push(next);add(next)}
 return {pitch,limit,before,remaining:count,faces,targetMicrometres:250,
   status:count?"SAMPLE_LIMIT":"GEOMETRIC_TARGET_MET",
   scope:"Straight-line midpoint distances under maximum axis spacings in micrometres. Remaining faces are uncertified. This extension leaves the original random check unchanged."};
}
if(typeof module!=="undefined")module.exports={extendCoverage};
