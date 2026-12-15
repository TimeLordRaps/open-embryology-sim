"use strict";
function robustPlans(layer,designs,settings){
 const {processor,link,shared,copy,increase,premium,limit}=settings;
 const weightsFor=typeof module==="undefined"?failureWeights:require("./observation_probability").failureWeights;
 if(![processor,link,shared,copy,increase].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||
    !Number.isSafeInteger(premium)||premium<0||!Number.isSafeInteger(limit)||limit<0)
   throw RangeError("Invalid stress settings");
 const mode=settings.mode??'corners';
 if(!['corners','grid','full'].includes(mode))throw RangeError("Invalid search mode");
 const steps=mode==='corners'?1:4;
 function levels(p){
   const end=Math.min(1,p+increase);
   return [...new Set(Array.from({length:steps+1},(_,i)=>i===steps?end:p+(end-p)*i/steps))];
 }
 const states=[];
 for(const p of levels(processor))for(const l of levels(link)){
   const weights=(s,c)=>{
     const w=weightsFor(p,l,s);
     return Float64Array.from({length:256},(_,k)=>{
       const a=k>>4,b=k&15;
       return w[a]*((1-c)*w[b]+(a===b?c:0));
     });
   };
   states.push({p,l,base:weights(shared,copy),samples:mode==='full'?
     [weights(0,0),weights(.5,0),weights(1,0),weights(0,1),weights(1,1)]:null});
 }
 const plans=designs.map(d=>{
   if(!Number.isInteger(d.mask)||d.mask<0||d.mask>15||!Number.isSafeInteger(d.cost)||d.cost<0)
     throw RangeError("Invalid placement");
   const scenarios=[];
   const counts=Array.from({length:256},(_,k)=>{
     const a=k>>4,b=k&15,hits=layer[16*a+(a&d.mask&~b)];
     if(!hits||hits.length!==4||!hits.every(v=>Number.isInteger(v)&&v>=0&&v<=12))
       throw RangeError("Invalid demand scores");
     return hits;
   });
   for(const {p,l,base,samples} of states){
     function score(weights){
       const scores=[0,0,0,0];
       for(let k=0;k<256;k++)for(let j=0;j<4;j++)scores[j]+=weights[k]*counts[k][j]/12;
       return scores;
     }
     const values=samples?.map(score);
     score(base).forEach((success,i)=>{
       let best={p,l,site:19+i,success,shared,copy};
       function consider(value,s,c){
         if(value<best.success)best={p,l,site:19+i,success:value,shared:s,copy:c};
       }
       if(values){
         // Affine in copy. At copy=0 the two weight factors give a quadratic in shared.
         const [lo,mid,hi,left,right]=values.map(v=>v[i]);
         consider(lo,0,0);consider(hi,1,0);consider(left,0,1);consider(right,1,1);
         const a=2*(hi+lo-2*mid),b=hi-lo-a;
         if(a>1e-14){
           const x=-b/(2*a);
           if(x>0&&x<1)consider(lo+x*(b+a*x),x,0);
         }
       }
       scenarios.push(best);
     });
   }
   const worst=scenarios.reduce((a,b)=>a.success<=b.success+1e-12?a:b);
   const scaled=d.cost*(100+premium);
   return {mask:d.mask,nominal:d.success,highCost:scaled/100,fits:scaled<=limit*100,worst,scenarios};
 });
 return plans.sort((a,b)=>Number(b.fits)-Number(a.fits)||Math.round(1e12*b.worst.success)-Math.round(1e12*a.worst.success)||
   a.highCost-b.highCost||a.mask-b.mask);
}
module.exports={robustPlans};
