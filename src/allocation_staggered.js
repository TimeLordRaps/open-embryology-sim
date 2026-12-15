"use strict";
const {Worker,isMainThread,parentPort,workerData}=require("node:worker_threads");
const {study}=require("./allocation_shared_repeats");
const {booking}=require("./allocation_repeat_budget");
const scenarios=[false,true].flatMap(stagger=>[false,true].map(reserve=>({stagger,reserve})));
function reserved(day,reserve){
 return +(reserve&&[1,3,5].includes(day%7));
}
function allocate(pairs,every,mode,cap,flex,{stagger,reserve}){
 if(pairs.length!==12||pairs.some(a=>a.length!==120)||!Number.isInteger(cap)||cap<1||cap>12||
   ![5,10].includes(every)||![flex,stagger,reserve].every(x=>typeof x==="boolean"))throw RangeError("Invalid calendar");
 const days=pairs.map(()=>[]),history=pairs.map(()=>[]),load=Array(stagger?131:120).fill(0);
 const offset=i=>stagger?i:0;
 let moved=0;
 for(let day=1;day<=load.length;day++){
   const order=[];
   for(let i=0;i<12;i++){
     const local=day-offset(i);
     if(local>0&&local<=120&&(local-1)%every===0)order.push(i);
   }
   const rotation=Math.floor((day-1)/every)%12;
   order.sort((i,j)=>history[i].length-history[j].length||(i-rotation+12)%12-(j-rotation+12)%12);
   for(const i of order){
     const dates=Array.from({length:every},(_,j)=>day+j);
     const request=booking(every,mode);
     const due=dates.find(d=>request(d-offset(i),history[i]));
     const candidates=flex?dates.sort((a,b)=>Math.abs(a-due)-Math.abs(b-due)||a-b):[due];
     const date=candidates.find(d=>load[d-1]+reserved(d,reserve)<cap);
     if(date){
       days[i].push(date-offset(i));
       load[date-1]++;
       moved+=+(date!==due);
     }
   }
   // Read a pair only after all decisions for the site day have been made.
   for(let i=0;i<12;i++)if(days[i].at(-1)===day-offset(i))history[i].push(pairs[i][day-offset(i)-1]);
 }
 return {days,load,moved};
}
module.exports={allocate,reserved};
if(require.main===module){
 if(!isMainThread)parentPort.postMessage(study(workerData,{scenarios,allocate}));
 else Promise.all(require("../fixtures/allocation_repeat_budget.json").map(({id,source})=>new Promise((resolve,reject)=>{
   const w=new Worker(__filename,{workerData:{id,source}});
   let data;
   w.once("message",x=>data=x);
   w.once("error",reject);
   w.once("exit",code=>code||!data?reject(Error("Incomplete simulation")):resolve(data));
 }))).then(data=>require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_staggered.json"),JSON.stringify(data.flat()))).catch(e=>{console.error(e);process.exitCode=1;});
}
