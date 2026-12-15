"use strict";
// Fixed before drawing. Reject the first count above 1% if the probability
// of zero hits is strictly below 1/20. Retain a census for small populations.
function middleHoldoutPlan(population){
 if(!Number.isSafeInteger(population)||population<0||population>2**32)throw RangeError("Invalid population");
 const allowed=Math.floor(population/100);
 let samples=0,miss=1n,all=1n;
 if(population<=96)samples=population;
 else while(20n*miss>=all){
   miss*=BigInt(population-allowed-1-samples);
   all*=BigInt(population-samples);
   samples++;
   if(samples>299)throw Error("Sample size bound exceeded");
 }
 return {population,samples,allowed,targetFraction:0.01,confidence:0.95,
   rule:"Fixed before draw. Census through 96 faces. Otherwise size for a 1% upper limit with zero possible exceptions."};
}

// Uniform sampling of one-based face ordinals, excluding geometry picks.
// Rejection before modulo avoids uneven probabilities. Save the actual draw.
function middleHoldoutFaces(total,sites,draw=()=>crypto.getRandomValues(new Uint32Array(1))[0]){
 const used=new Set(sites.map(s=>s.face));
 if(!Number.isInteger(total)||total<1||total>2**32||used.size!==sites.length||
    [...used].some(i=>!Number.isInteger(i)||i<1||i>total))throw RangeError("Invalid face population");
 const remaining=total-used.size;
 const {samples}=middleHoldoutPlan(remaining);
 const faces=[];
 if(remaining===samples){
   for(let i=1;i<=total;i++)if(!used.has(i))faces.push(i);
 }else{
   const limit=Math.floor(2**32/total)*total;
   while(faces.length<samples){
     const word=draw();
     if(!Number.isInteger(word)||word<0||word>=2**32)throw Error("Invalid random word");
     if(word>=limit)continue;
     const face=1+word%total;
     if(!used.has(face)){faces.push(face);used.add(face)}
   }
 }
 return faces;
}

// Invert the lower tail of a hypergeometric count for a one-sided 95% limit.
// Integer comparison keeps the 1/20 threshold exact even for large populations.
function middleUpperCount(N,n,x){
 if(![N,n,x].every(Number.isSafeInteger)||x<0||x>n||n>N||n>299||N>2**32)throw RangeError("Invalid sample counts");
 function choose(a,b){
   if(a<b||b<0)return 0n;
   let c=1n;
   for(let j=1;j<=b;j++)c=c*BigInt(a-j+1)/BigInt(j);
   return c;
 }
 const denominator=choose(N,n);
 let low=x,high=N-n+x;
 while(low<high){
   const mid=Math.ceil((low+high)/2);
   // Start at the first feasible term, then advance by exact ratios.
   const first=Math.max(0,n-(N-mid));
   let term=choose(mid,first)*choose(N-mid,n-first),tail=term;
   for(let i=first;i<x;i++){
     term=term*BigInt(mid-i)*BigInt(n-i)/(BigInt(i+1)*BigInt(N-mid-n+i+1));
     tail+=term;
   }
   if(20n*tail>=denominator)low=mid;
   else high=mid-1;
 }
 return low;
}

function middleHoldoutCheck(total,selected,training,faces,tests){
 const population=total-training.length;
 const plan=middleHoldoutPlan(population);
 if(!training.length||faces.length!==tests.length||tests.length!==plan.samples||
    new Set(faces).size!==faces.length||faces.some(i=>!Number.isInteger(i)||i<1||i>total))
   throw Error("Incomplete holdout");
 const definite=new Set(),possible=new Set(),cases={};
 for(const key of ["centres","edges","table"]){
   const receiving=run=>{
     const intervals=run.cases[key].history.at(-1).intervals;
     const r=intervals.find(t=>t.label!==selected);
     if(!r||!intervals.some(t=>t.label===selected)||!(0<=r.low&&r.low<=r.high&&r.high<=1))
       throw Error("Invalid receiving interval");
     return r;
   };
   const original=training.map(receiving);
   const low=Math.min(...original.map(t=>t.low)),high=Math.max(...original.map(t=>t.high));
   const outside=[],ambiguous=[];
   tests.forEach((run,i)=>{
     const r=receiving(run);
     if(r.label!==original[0].label)throw Error("Changed receiver");
     if(r.high<low||r.low>high){outside.push(faces[i]);definite.add(faces[i])}
     else if(r.low<low||r.high>high)ambiguous.push(faces[i]);
     else return;
     possible.add(faces[i]);
   });
   cases[key]={low,high,outside,ambiguous};
 }
 const upper=middleUpperCount(population,faces.length,possible.size);
 return {population,plan,targetStatus:!population?"NO_REMAINING_FACES":
   upper<=plan.allowed?"WITHIN_TARGET":"NOT_ESTABLISHED",faces,tests,cases,definite:[...definite],possible:[...possible],upper,
   method:"Uniform draw without replacement from remaining faces, or census at 96 or fewer. One-sided 95% upper count for concentrations beyond the fixed geometric sample envelope in any spacing scenario. Ambiguous intervals count as possible exceptions. Conditional on numerical intervals and this single survey. Face counts are not surface area.",
   wholeInterfaceExtrema:"UNKNOWN"};
}
if(typeof module!=="undefined")module.exports={middleHoldoutPlan,middleHoldoutFaces,middleUpperCount,middleHoldoutCheck};
