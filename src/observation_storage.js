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
 for(const period of [0,5])for(const storage of [null,2,8,16])for(const order of ["oldest","newest"]){
   const link={isolated:[19,20],from:71,length:120,period,upload:1,storage,order};
   const plan=routeReports(cohort,[],71,0,2,policy,3,link);
   const id=[policy,period,storage??"unlimited",order].join("/");
   if(!i)plans.push({id,policy,link,waiting:plan.reportSteps,
     uploadWait:plan.buffered.reduce((a,b)=>a+b,0),peakBox:Math.max(...plan.peakBox),
     fullSlots:plan.fullSlots.reduce((a,b)=>a+b,0),
     worst:Math.max(...plan.arrivals.map((t,j)=>t-j-1))});
   for(const name of ["stable","positive","variable"]){
     const {status,elapsed}=replayArrivals(cohort,"same","all",scenarios[name],onset,6,plan.backlog.length-1,plan.arrivals);
     records.push({id,seed,name,status,elapsed});
   }
 }
}
console.log(JSON.stringify({seeds,onset,size,plans,records}));
