"use strict";
// A functioning duplicate replaces its failed counterpart without extra throughput.
function duplicateWeights(weights,duplicate,coupling){
 if(![0,3,12,15].includes(duplicate)||!Number.isFinite(coupling)||coupling<0||coupling>1||
    !Array.isArray(weights)||weights.length!==16||!Array.from(weights).every(x=>Number.isFinite(x)&&x>=0)||
    Math.abs(weights.reduce((s,x)=>s+x,0)-1)>1e-10)throw RangeError("Invalid redundancy model");
 if(!duplicate||coupling===1)return weights.slice();
 const result=weights.map(x=>x*coupling);
 for(let first=0;first<16;first++)for(let second=0;second<16;second++){
   const failed=first&(second|~duplicate);
   result[failed]+=(1-coupling)*weights[first]*weights[second];
 }
 return result;
}
function delaySummary(states,weights){
 const stats=(typeof module==="undefined"?expectation:require("./observation_probability").expectation)(states,weights);
 const distribution=new Map();
 let mean=0;
 for(const {mask,maxima,totals} of states){
   if(maxima.length!==48||totals.length!==48)throw RangeError("Missing times");
   for(let j=0;j<48;j++){
     const max=maxima[j],total=totals[j],mass=weights[mask]/48;
     if(!Number.isSafeInteger(max)||max<0||!Number.isSafeInteger(total)||total<max||total>211*max)
       throw RangeError("Invalid delays");
     mean+=mass*total/211;
     distribution.set(max,(distribution.get(max)||0)+mass);
   }
 }
 let left=.05,tail=0;
 for(const [max,mass] of [...distribution].sort((a,b)=>b[0]-a[0])){
   const take=Math.min(left,mass);
   tail+=max*take;
   left-=take;
   if(left<=0)break;
 }
 return {...stats,mean,tail:tail/.05};
}
module.exports={duplicateWeights,delaySummary};
