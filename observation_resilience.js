"use strict";
const {routeReports}=require("./observation_routing");
const {interleaveSites}=require("./observation_outage");
const {clusterRequests}=require("./observation_demand");
const {study}=require("./observation_replay");
const {delays}=require("./observation_backup");
const failures={
 available:{processor:[19,20],link:[19,20],breaks:[]},
 processor19:{processor:[20],link:[19,20],breaks:[]},
 link19:{processor:[19,20],link:[20],breaks:[]},
 sharedProcessor:{processor:[],link:[19,20],breaks:[]},
 sharedLink:{processor:[19,20],link:[],breaks:[]},
 repeated:{processor:[19,20],link:[19,20],breaks:[[115,135],[155,175]]},
 combined:{processor:[],link:[],breaks:[]}
};
function stress(rows,c,expanded,delay,sharing,failure){
 if(!Object.hasOwn(failures,failure)||!delays.includes(delay)||typeof sharing!=="boolean"||
   typeof expanded!=="boolean")throw RangeError("Invalid disruption");
 return replayStandby(rows,c,expanded,delay,sharing,failures[failure]);
}
function replayStandby(rows,c,expanded,delay,sharing,availability){
 const intake=c.intake*(expanded?2:1);
 const link={isolated:[19,20],from:71,length:120,period:c.period,
   storage:expanded?16:2,upload:expanded?4:1,intake,reserve:intake/4,lend:true,
   standby:{at:71+delay,...availability}};
 if(sharing)link.sharing={start:71+delay,end:191};
 return routeReports(rows,[19,20],71,40,expanded?4:2,"local",3,link);
}
function resilience(cases){
 const base=interleaveSites(study());
 const schedules=cases.map(c=>clusterRequests(base,c.site,c.start));
 const results=[];
 for(const expanded of [false,true])for(const delay of delays)for(const sharing of [false,true])
   for(const failure of Object.keys(failures)){
     const outcomes=cases.map((c,i)=>{
       const p=stress(schedules[i],c,expanded,delay,sharing,failure);
       const waits=p.arrivals.map((t,j)=>t-j-1);
       const late=waits.filter(x=>x>24).length,worst=Math.max(...waits);
       const prior=c.records.find(r=>r.expanded===expanded&&r.delay===delay&&r.mask===(sharing?7:3));
       if(failure==="available"&&(prior.late!==late||prior.worst!==worst||prior.waiting!==p.reportSteps))
         throw Error("Successful activation replay changed");
       return {late,worst,waiting:p.reportSteps,priorLate:prior.late};
     });
     results.push({expanded,delay,sharing,failure,outcomes});
   }
 return {failures,results};
}
module.exports={failures,stress,resilience,replayStandby};
