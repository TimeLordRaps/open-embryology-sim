"use strict";
function interleaveSites(rows){
 const groups=new Map();
 for(const row of rows){
   if(!Number.isInteger(row.site))throw RangeError("Missing site");
   if(!groups.has(row.site))groups.set(row.site,[]);
   groups.get(row.site).push(row);
 }
 const result=[];
 for(let j=0;result.length<rows.length;j++)
   for(const group of groups.values())if(j<group.length)result.push(group[j]);
 return result;
}
// Reports from affected sites share one recovery service. Other sites bypass it.
function outageSchedule(rows,sites,start,duration,capacity){
 if(![start,duration,capacity].every(Number.isSafeInteger)||start<1||start>rows.length||
   duration<0||duration>rows.length||capacity<1||!Array.isArray(sites)||
   sites.some(id=>!rows.some(r=>r.site===id)))throw RangeError("Invalid outage");
 const arrivals=[],waiting=[],backlog=[0],affected=new Set(sites);
 let peak=0,cleared=null,head=0;
 for(let t=1;t<=rows.length||head<waiting.length;t++){
   if(t<=rows.length){
     if(affected.has(rows[t-1].site))waiting.push(t);
     else arrivals[t-1]=t;
   }
   if(t<start||t>=start+duration){
     for(let j=0;j<capacity&&head<waiting.length;j++)arrivals[waiting[head++]-1]=t;
   }
   const depth=waiting.length-head;
   backlog.push(depth);
   peak=Math.max(peak,depth);
   if(peak&&t>=start+duration&&depth===0&&cleared===null)cleared=t;
 }
 return {arrivals,backlog,peak,cleared,reportSteps:backlog.reduce((a,b)=>a+b,0)};
}
module.exports={interleaveSites,outageSchedule};
if(require.main===module){
 const {build}=require("./observation_shift");
 const {replayArrivals}=require("./observation_alarm");
 const {seeds,scenarios,onset,size}=require("../fixtures/observation_alarm.json");
 const {rows}=build(seeds),records=[],plans=[];
 for(const [i,seed] of seeds.entries()){
   const cohort=interleaveSites(rows.slice(size*i,size*(i+1)));
   for(const sites of [[],[19],[19,20],[19,20,21,22]])for(const capacity of [1,2,4]){
     if(!sites.length&&capacity!==1)continue;
     const plan=outageSchedule(cohort,sites,71,40,capacity);
     const {arrivals,backlog,...stats}=plan;
     if(i===0)plans.push({sites,capacity,...stats});
     for(const mode of ["same","rotate","once"])for(const [name,scenario] of Object.entries(scenarios)){
       const {trace,...result}=replayArrivals(cohort,mode,"all",scenario,onset,6,backlog.length-1,arrivals);
       records.push({seed,sites,capacity,mode,name,...result});
     }
   }
 }
 console.log(JSON.stringify({seeds,onset,size,start:71,duration:40,threshold:6,scenarios,plans,records}));
}
