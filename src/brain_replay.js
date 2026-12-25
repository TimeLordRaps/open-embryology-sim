"use strict";
// One path of sequentially checked edits, with no target labels between endpoints.
function atlasReplay(a,b,w=brainGrid().width,h=brainGrid().height,settle=true){
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length!==b.length||
    ![w,h,a.length/(w*h)].every(v=>Number.isInteger(v)&&v>=3&&v<=256))throw RangeError("Invalid grid");
 const left=labelDepth(a,w,h),right=labelDepth(b,w,h);
 if(left[0]===65535||right[0]===65535)return null;
 const schedule=new Uint8Array(a.length);
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])schedule[i]=Math.floor(8*left[i]/(left[i]+right[i]));
 const {journal,changed,requested,recovery}=constrainBrainMap(a,b,w,h,false,schedule,settle);
 const initial=new Uint32Array(10);
 for(const c of a)initial[c]++;
 return (tick,steps)=>{
   if(!Number.isInteger(tick)||!Number.isInteger(steps)||steps<2||steps>40||tick<0||tick>steps)
     throw RangeError("Invalid replay time");
   // Reserve the last step exclusively for unresolved changes.
   // Keep the original first half intact. Spread the extra work uniformly
   // over the remaining checked frames, avoiding a second abrupt jump.
   const last=steps-1, anchor=Math.floor(steps/2);
   const original=changed-recovery.recovered;
   const extra=tick<=anchor?0:recovery.recovered*(tick-anchor)/(last-anchor);
   const accepted=tick>=last?changed:Math.round(tick/last*original+extra);
   const data=a.slice(),counts=initial.slice();
   for(let j=0;j<accepted;j++){
     const i=journal[j];
     counts[a[i]]--;counts[b[i]]++;data[i]=b[i];
   }
   if(tick===steps){
     data.set(b);counts.fill(0);
     for(const c of b)counts[c]++;
   }
   return {data,counts,accepted,changed,requested,recovery,remaining:requested-changed,endpoint:tick===0||tick===steps};
 };
}
