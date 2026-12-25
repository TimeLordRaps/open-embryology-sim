"use strict";
// Each opposite pair samples a possible straight path through the midpoint.
// Vote only when the same code appears at both ends of that path.
function spatialMidpoint(a,b,w=brainGrid().width,h=brainGrid().height){
 const replay=atlasReplay(a,b,w,h,false);
 if(!replay)return null;
 const base=replay(20,40).data,proposal=base.slice(),stride=w*h;
 const offsets=[],votes=new Uint8Array(10);
 for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)
   if(x||y||z)offsets.push(x+w*y+stride*z);
 for(let i=stride;i<a.length-stride;i++){
   if(a[i]===b[i]||i%w===0||i%w===w-1||i%stride<w||i%stride>=stride-w)continue;
   votes.fill(0);
   for(const d of offsets)if(a[i-d]===b[i+d])votes[a[i-d]]++;
   let best=0;
   for(let c=1;c<10;c++)if(votes[c]>votes[best])best=c;
   if(best===a[i]||best===b[i]||votes[best]<3)continue;
   if(votes.indexOf(votes[best])===votes.lastIndexOf(votes[best]))proposal[i]=best;
 }
 const result=constrainBrainMap(base,proposal,w,h,true);
 const counts=new Uint32Array(10),difference=new Uint8Array(a.length);
 for(let i=0;i<a.length;i++){
   counts[result.data[i]]++;
   difference[i]=+(base[i]!==result.data[i]);
 }
 return {...result,counts,difference,base};
}

// Preserve the first half of a leg. Try a second edit order from its
// halfway state, allowing every depth immediately. Keep only a strict gain.
function spatialLeg(a,b,w,h){
 const path=atlasReplay(a,b,w,h);
 if(!path)return null;
 const cache=new Map();
 return (tick,steps)=>{
   const frame=path(tick,steps),anchor=Math.floor(steps/2);
   if(steps<4||tick<=anchor||!frame.remaining)return {...frame,saved:0};
   if(!cache.has(steps)){
     const start=path(anchor,steps);
     const trial=constrainBrainMap(start.data,b,w,h,false,new Uint8Array(a.length),true);
     const remaining=trial.requested-trial.changed;
     cache.set(steps,remaining<frame.remaining?{start,journal:trial.journal,remaining}:null);
   }
   const alt=cache.get(steps);
   if(!alt)return {...frame,saved:0};
   const {start,journal,remaining}=alt;
   const saved=frame.remaining-remaining;
   if(tick===steps)return {data:frame.data,counts:frame.counts,remaining,saved};
   const data=start.data.slice(),counts=start.counts.slice();
   const n=Math.round(journal.length*(tick-anchor)/(steps-1-anchor));
   for(let j=0;j<n;j++){
     const i=journal[j];
     counts[data[i]]--;counts[b[i]]++;data[i]=b[i];
   }
   return {data,counts,remaining,saved};
 };
}

// Two ordered paths with an exact spatial midpoint. Each leg reports its
// own unresolved jump. Disagreement includes timing as well as third labels.
function spatialReplay(a,b,w=brainGrid().width,h=brainGrid().height){
 const mid=spatialMidpoint(a,b,w,h);
 if(!mid)return null;
 const original=atlasReplay(a,b,w,h,false);
 const first=spatialLeg(a,mid.data,w,h),second=spatialLeg(mid.data,b,w,h);
 if(!first||!second)return null;
 const reports=new Map();

 return (tick,steps)=>{
   if(!Number.isInteger(steps)||steps%2||steps<4||steps>40)
     throw RangeError("Spatial replay requires an even number of steps from 4 to 40");
   const base=original(tick,steps).data,half=steps/2;
   if(!reports.has(half)){
     const left=first(half,half),right=second(half,half);
     reports.set(half,{midpointJump:left.remaining,endJump:right.remaining,saved:left.saved+right.saved});
   }
   const frame=tick<=half?first(tick,half):second(tick-half,half);
   const difference=new Uint8Array(a.length);
   for(let i=0;i<a.length;i++)difference[i]=+(frame.data[i]!==base[i]);
   return {data:frame.data,counts:frame.counts,endpoint:tick===0||tick===steps,
     difference,base,...reports.get(half),third:mid.changed,proposals:mid.requested};
 };
}
