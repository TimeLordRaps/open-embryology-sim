"use strict";
const {routeReports}=require("./observation_routing");
const {interleaveSites}=require("./observation_outage");
const {clusterRequests}=require("./observation_demand");
const {study}=require("./observation_replay");
const delays=[0,6,12,18,24,30,40];
function replay(rows,c,expanded,mask,delay){
 if(c.policy!=="local"||typeof expanded!=="boolean"||!Number.isInteger(mask)||mask<0||mask>7||!delays.includes(delay))
   throw RangeError("Invalid backup scenario");
 const intake=c.intake*(expanded?2:1);
 const link={isolated:[19,20],from:71,length:mask&2?delay:120,period:c.period,
   storage:expanded?16:2,upload:expanded?4:1,intake,reserve:intake/4,lend:true};
 if(mask&4)link.sharing={start:71+delay,end:191};
 return routeReports(rows,[19,20],71,mask&1?delay:40,expanded?4:2,"local",3,link);
}
function backupExperiment(cases){
 const base=interleaveSites(study());
 return cases.filter(c=>c.blocked).map(c=>{
   const rows=clusterRequests(base,c.site,c.start);
   const records=[];
   for(const expanded of [false,true])for(const delay of delays)for(let mask=0;mask<8;mask++){
     const plan=replay(rows,c,expanded,mask,delay);
     const waits=plan.arrivals.map((t,i)=>t-i-1);
     const late=waits.filter(w=>w>24).length,worst=Math.max(...waits);
     const reference=mask===0?c.plans[expanded?15:0]:mask===2&&delay===0?c.plans[expanded?31:16]:null;
     if(reference&&(reference.deliveryLate!==late||reference.deliveryMax!==worst||reference.waiting!==plan.reportSteps))
       throw Error("Reference mismatch");
     records.push({expanded,delay,mask,late,worst,remote:plan.loans.reduce((a,b)=>a+b,0),waiting:plan.reportSteps});
   }
   return {site:c.site,start:c.start,intake:c.intake,period:c.period,records};
 });
}
module.exports={delays,replay,backupExperiment};
