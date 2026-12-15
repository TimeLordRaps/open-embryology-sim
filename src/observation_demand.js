"use strict";
function clusterRequests(rows,site,start){
 if(!Number.isInteger(start)||start<1||start+47>rows.length||![19,20,21,22].includes(site))throw RangeError("Invalid demand window");
 const first=start-1,block=rows.slice(first,first+48);
 return [...rows.slice(0,first),...block.filter(r=>r.site===site),
   ...block.filter(r=>r.site!==site),...rows.slice(first+48)];
}
module.exports={clusterRequests};
if(require.main===module){
 const {study}=require("./observation_replay");
 const {interleaveSites}=require("./observation_outage");
 const {routeReports}=require("./observation_routing");
 const base=interleaveSites(study()),records=[];
 for(const site of [19,20,21,22])for(const start of [49,73,97]){
   const rows=clusterRequests(base,site,start);
   for(const policy of ["local","neighbors","pooled"])for(const intake of [8,16])
   for(const period of [0,5])for(const rule of ["shared","equal","adaptive"]){
     const link={isolated:[19,20],from:71,length:120,period,upload:1,storage:2,intake,
       reserve:rule==="shared"?0:rule==="equal"?intake/4:1,lend:rule!=="shared",adaptive:rule==="adaptive"};
     const plan=routeReports(rows,[19,20],71,40,2,policy,3,link);
     const bySite=[19,20,21,22].map(origin=>{
       const ids=rows.flatMap((r,i)=>r.site===origin?[i]:[]);
       return {origin,worst:Math.max(...ids.map(i=>plan.arrivals[i]-i-1)),
         worstIntake:Math.max(...ids.map(i=>plan.admitted[i]-i-1)),
         receivedAt120:ids.filter(i=>plan.arrivals[i]<=120).length};
     });
     records.push({site,start,policy,intake,period,rule,bySite,waiting:plan.reportSteps,
       worst:Math.max(...bySite.map(s=>s.worst)),receivedAt120:bySite.reduce((n,s)=>n+s.receivedAt120,0)});
   }
 }
 console.log(JSON.stringify({size:base.length,records}));
}
