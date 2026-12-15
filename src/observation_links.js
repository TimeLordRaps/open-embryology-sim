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
 for(const sites of [[],[19,20]])for(const policy of ["local","pooled","neighbors"])
 for(const isolated of [[],[19],[19,20],[19,20,21,22]])
 for(const period of isolated.length?[0,5,10]:[0])for(const upload of [1,4]){
   const link={isolated,period,upload,from:71,length:60};
   const plan=routeReports(cohort,sites,71,40,2,policy,3,link);
   const id=[sites.length,policy,isolated.length,period,upload].join("/");
   if(!i)plans.push({id,sites,policy,link,waiting:plan.reportSteps,
     uploadWait:plan.buffered.reduce((a,b)=>a+b,0),peakBuffered:Math.max(...plan.buffered),
     remote:plan.loans.reduce((a,b)=>a+b,0),worst:Math.max(...plan.arrivals.map((t,j)=>t-j-1))});
   for(const name of ["stable","positive"]){
     const {status,elapsed}=replayArrivals(cohort,"same","all",scenarios[name],onset,6,plan.backlog.length-1,plan.arrivals);
     records.push({id,seed,name,status,elapsed});
   }
 }
}
console.log(JSON.stringify({seeds,onset,size,plans,records}));
