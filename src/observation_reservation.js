"use strict";
const {routeReports}=require("./observation_routing");
const {interleaveSites}=require("./observation_outage");
const {build}=require("./observation_shift");
const {replayArrivals}=require("./observation_alarm");
const {seeds,onset,size,scenarios}=require("../fixtures/observation_alarm.json");
const {rows}=build(seeds);
const plans=[],records=[];
for(const [i,seed] of seeds.entries()){
 const cohort=interleaveSites(rows.slice(i*size,(i+1)*size));
 for(const policy of ["local","pooled","neighbors"])
 for(const period of [0,5])for(const intake of [8,16])for(const [reserve,lend] of [[0,false],[1,false],[1,true],[intake/4,false],[intake/4,true]]){
   const link={isolated:[19,20],from:71,length:120,period,upload:1,storage:2,intake,reserve,lend,admission:"oldest"};
   const plan=routeReports(cohort,[19,20],71,40,2,policy,3,link);
   const id=[policy,period,intake,reserve,lend?"lend":"strict"].join("/");
   if(!i){
     const bySite=[19,20,21,22].map(site=>{
       const events=cohort.flatMap((row,j)=>row.site===site?[j]:[]);
       return {site,count:events.length,worstIntake:Math.max(...events.map(j=>plan.admitted[j]-j-1)),
         worst:Math.max(...events.map(j=>plan.arrivals[j]-j-1)),
         receivedAt120:events.filter(j=>plan.arrivals[j]<=120).length};
     });
     plans.push({id,policy,link,unused:plan.withheld.reduce((a,b)=>a+b,0),waiting:plan.reportSteps,bySite,peakDeferred:Math.max(...plan.deferred),
       deferredSteps:plan.deferred.reduce((a,b)=>a+b,0)});
   }
   for(const name of ["stable","positive","variable"]){
     const {status,elapsed}=replayArrivals(cohort,"same","all",scenarios[name],onset,6,plan.backlog.length-1,plan.arrivals);
     records.push({id,seed,name,status,elapsed});
   }
 }
}
console.log(JSON.stringify({seeds,onset,size,plans,records}));
