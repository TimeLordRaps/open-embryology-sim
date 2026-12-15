"use strict";
const {createHash}=require("node:crypto");
const {booking}=require("./allocation_repeat_budget");
const {reserved}=require("./allocation_staggered");
const {caseFactory}=require("./allocation_growth_mixture");

function arrivals(id,kind){
 if(!["steady","independent","cluster"].includes(kind))throw RangeError("Unknown arrivals");
 return Array.from({length:12},(_,i)=>{
   const counts=Array(120).fill(0);
   for(let j=0;j<120;j++){
     const key=[id,kind,kind==="cluster"?"site":i,j].join("/");
     const d=kind==="steady"?j:createHash("sha256").update(key).digest().readUInt32LE()%120;
     counts[d]++;
   }
   return counts;
 });
}
// Augment only if a complete reassignment exists. Earlier served requests stay served.
function match(options,capacity,augment){
 const slots=capacity.map(()=>[]);
 function place(i,seen){
   for(const d of options[i]){
     if(seen.has(d))continue;
     if(slots[d].length<capacity[d]){slots[d].push(i);return true;}
   }
   if(augment)for(const d of options[i]){
     if(seen.has(d))continue;
     seen.add(d);
     for(let k=0;k<slots[d].length;k++)if(place(slots[d][k],seen)){
       slots[d][k]=i;return true;
     }
   }
   return false;
 }
 options.forEach((_,i)=>place(i,new Set()));
 return slots;
}
function plan(pairs,counts,{every,mode,cap,reserve,policy}){
 if(![5,10].includes(every)||!Number.isInteger(cap)||cap<1||cap>12||typeof reserve!=="boolean"||
   !["fixed","flex","match"].includes(policy)||pairs.length!==12||counts.length!==12||
   counts.some(c=>c.length!==120||!c.every(v=>Number.isInteger(v)&&v>=0)||c.reduce((a,b)=>a+b,0)!==120))
   throw RangeError("Invalid calendar");
 const history=pairs.map(()=>[]),days=pairs.map(()=>[]),load=Array(120).fill(0);
 let moved=0,empty=0;
 for(let start=0;start<120;start+=every){
   const order=pairs.map((_,i)=>i),rot=start/every%12;
   order.sort((i,j)=>history[i].length-history[j].length||(i-rot+12)%12-(j-rot+12)%12);
   const dates=Array.from({length:every},(_,i)=>i);
   const due=order.map(i=>{
     const request=booking(every,mode);
     return dates.find(d=>request(start+d+1,history[i]));
   });
   const options=order.map((i,k)=>{
     const open=dates.filter(d=>counts[i][start+d]>0);
     if(!open.length)empty++;
     return policy==="fixed"?open.filter(d=>d===due[k]):open.sort((a,b)=>Math.abs(a-due[k])-Math.abs(b-due[k])||a-b);
   });
   const slots=match(options,dates.map(d=>cap-reserved(start+d+1,reserve)),policy==="match");
   slots.forEach((ids,d)=>{
     const day=start+d;
     load[day]=ids.length;
     for(const k of ids){
       const i=order[k],index=counts[i].slice(0,day).reduce((a,b)=>a+b,0);
       days[i].push(day+1);
       history[i].push(pairs[i][index]);
       moved+=+(due[k]!==d);
     }
   });
 }
 return {days,load,empty,moved};
}
function study({source,id}){
 const generate=caseFactory(source);
 const cases=Array.from({length:12},(_,i)=>generate(i+1));
 const rows=[];
 for(const kind of ["steady","independent","cluster"]){
   const counts=arrivals(id,kind);
   for(const direction of ["rise","fall"]){
     const pairs=cases.map((a,i)=>{
       let index=0;
       return counts[i].flatMap((n,day)=>Array.from({length:n},()=>{
         const high=(day>=49+(i+3*(id-19))%12)===(direction==="rise");
         const {pair,noise}=a[index++].fits.find(f=>f.factor===(high?2:1));
         return {pair,noise};
       }));
     });
     for(const every of [5,10])for(const mode of ["end","middle","responsive"])for(const cap of [1,2,3,4,6,12])
     for(const reserve of [false,true])for(const policy of ["fixed","flex","match"]){
       const spec={every,mode,cap,reserve,policy};
       rows.push({id,kind,direction,...spec,...plan(pairs,counts,spec)});
     }
   }
 }
 return {id,rows,counts:Object.fromEntries(["steady","independent","cluster"].map(k=>[k,arrivals(id,k)]))};
}
module.exports={arrivals,match,plan,study};
if(require.main===module){
 const data=require("../fixtures/allocation_repeat_budget.json").map(study);
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_irregular.json"),JSON.stringify(data));
}
