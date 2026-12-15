"use strict";
// Rank by conservative endpoints on a cheap local window. Only the
// subsequent full adaptive solves may contribute reported concentrations.
function middleTailSites(total,omit,screen,limit=4096,each=12){
 if(![total,limit,each].every(n=>Number.isSafeInteger(n)&&n>0)||total>2**32||limit>65536)
   throw RangeError("Invalid search budget");
 const pool=[];
 const count=Math.min(total,limit);
 for(let i=0;i<count;i++){
   const face=1+Math.floor(i*total/count);
   if(omit.has(face))continue;
   const {low,high}=screen(face);
   if(!(0<=low&&low<=high&&high<=1)||![low,high].every(Number.isFinite))
     throw RangeError("Invalid screening interval");
   pool.push({face,low,high});
 }
 const lower=pool.slice().sort((a,b)=>a.high-b.high||a.face-b.face);
 const upper=pool.slice().sort((a,b)=>b.low-a.low||a.face-b.face);
 const chosen=new Map();
 for(let i=0;i<Math.min(each,pool.length);i++){
   for(const row of [lower[i],upper[i]])chosen.set(row.face,row);
 }
 return {screened:pool.length,sites:Array.from(chosen.values())};
}
if(typeof module!=="undefined")module.exports={middleTailSites};
