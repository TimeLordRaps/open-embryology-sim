"use strict";
// A contrast removes the unobserved common size at one visit.
// Each case has two independent error streams, both followed across visits.
function replicateGaps(cases,metric,noise,share,seed=17657){
 if(![0,1,2].includes(metric)||![3,6].includes(noise)||![0,.5,.9].includes(share)||!Number.isSafeInteger(seed))throw RangeError("Invalid repeat study");
 const seen=new Set();
 return cases.map(c=>{
   const fields=[c.site,c.trial,c.cohort,c.planned];
   if(!fields.every(Number.isSafeInteger))throw RangeError("Invalid identity");
   const id=fields.join("/");
   if(seen.has(id))throw Error("Duplicate identity");
   seen.add(id);
   let h=2166136261;
   for(const x of [seed,id,metric].join("/"))h=Math.imul(h^x.charCodeAt(0),16777619);
   function uniform(){
     h=(h+0x6d2b79f5)>>>0;
     let x=Math.imul(h^(h>>>15),h|1);
     x^=x+Math.imul(x^(x>>>7),x|61);
     return (((x^(x>>>14))>>>0)+.5)/4294967296;
   }
   const normal=()=>Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
   function stream(){
     const bias=Math.sqrt(share)*normal();
     return [0,1].map(()=>noise*(bias+Math.sqrt(1-share)*normal()));
   }
   const a=stream(),b=stream();
   return a.map((v,i)=>v-b[i]);
 });
}
function estimateGaps(rows){
 const columns=[[],[]],pairs=[];
 for(const row of rows){
   if(!Array.isArray(row)||row.length!==2)throw RangeError("Expected two collection positions");
   for(let i=0;i<2;i++)if(row[i]!==null){
     if(!Number.isFinite(row[i]))throw RangeError("Invalid contrast");
     columns[i].push(row[i]);
   }
   if(!row.includes(null))pairs.push(row);
 }
 const avg=x=>x.reduce((s,v)=>s+v,0)/x.length;
 const deviations=columns.map(x=>{
   if(x.length<2)return null;
   const mean=avg(x);
   return Math.sqrt(x.reduce((s,v)=>s+(v-mean)**2,0)/(2*(x.length-1)));
 });
 let fraction=null;
 if(pairs.length>=2){
   const means=[0,1].map(i=>avg(pairs.map(row=>row[i])));
   let product=0,power=0;
   for(const [a,b] of pairs){
     const x=a-means[0],y=b-means[1];
     product+=x*y;
     power+=x*x+y*y;
   }
   if(power>0)fraction=2*product/power;
 }
 return {counts:columns.map(x=>x.length),deviations,paired:pairs.length,fraction};
}
if(typeof module!=="undefined")module.exports={replicateGaps,estimateGaps};
