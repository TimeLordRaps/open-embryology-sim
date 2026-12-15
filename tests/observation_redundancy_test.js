"use strict";
const assert=require("node:assert/strict");
const {duplicateWeights,delaySummary}=require("../src/observation_redundancy");
const {failureWeights}=require("../src/observation_probability");
const groups=require("../fixtures/observation_probability.json");
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,[a,b]);
for(const p of [0,.1,.5,1])for(const l of [0,.2,.5,1])for(const shared of [0,.5,1]){
 const w=failureWeights(p,l,shared);
 for(const mask of [0,3,12,15])for(const q of [0,.25,.5,.75,1]){
   const result=duplicateWeights(w,mask,q);
   close(result.reduce((a,b)=>a+b),1);
   if(q===1||!mask)assert.deepEqual(result,w);
   for(const [i,rate] of [p,p,l,l].entries()){
     const marginal=result.reduce((n,x,j)=>n+((j>>i)%2)*x,0);
     close(marginal,(mask>>i)%2?q*rate+(1-q)*rate*rate:rate);
   }
   if(mask===15)close(result[15],q*w[15]+(1-q)*w[15]**2);
   if(shared===0&&q===0&&mask===15)failureWeights(p*p,l*l,0).forEach((x,i)=>close(x,result[i]));
 }
}
for(const {states} of groups){
 const w=failureWeights(.1,.2,.5),h=duplicateWeights(w,15,0);
 const {mean,tail}=delaySummary(states,h);
 let direct=0;
 for(let i=0;i<16;i++)for(let j=0;j<16;j++){
   const both=states[i&j];
   direct+=both.totals.reduce((a,b)=>a+b)*w[i]*w[j]/(48*211);
 }
 close(mean,direct);
 const uniform=delaySummary(states,Array(16).fill(1/16));
 const sorted=states.flatMap(s=>s.maxima).sort((a,b)=>b-a);
 close(uniform.tail,(sorted.slice(0,38).reduce((a,b)=>a+b)+.4*sorted[38])/38.4);
 assert.ok(tail>=mean&&tail<=sorted[0]+1e-8);
}
for(const invalid of [-1,1.2,NaN])assert.throws(()=>duplicateWeights(failureWeights(.1,.2,.5),15,invalid));
console.log("960 weight combinations and 28 weighted delay groups passed");
