"use strict";
const replayServices=typeof module==="undefined"?{capacityPlan,access,scenarios}:
 {capacityPlan:require("./capacity").capacityPlan,access:require("./trajectory").access,scenarios:require("./velocity").scenarios};

function scheduleEncounter({count,origin,starts,outage,delay,budget,deadline}){
 if(!Number.isInteger(count)||count<1||count>4)throw RangeError("Invalid encounter count");
 const required=["Blood pressure check","Blood count","Ultrasound"];
 const input={cases:Array.from({length:count},()=>({arrival:0,origin,budget,deadline,required})),
   lanes:{Harbor:starts,Ridge:starts,Valley:starts},outage,delay};
 const {queued,best}=replayServices.capacityPlan(input,replayServices.access);
 return {input,groups:{queued:queued?.encounters??[],best:best?.encounters??[]},queued:queued?.encounters.at(-1)??null,best:best?.encounters.at(-1)??null};
}

// Keep scheduling and observation availability separate. Do not request a current
// reading from the fixture until its own service has returned a report.
function encounterSnapshot(person,index,metric,hour,schedule,readScan){
 if(!Number.isInteger(hour)||hour<0||hour>168)throw RangeError("Invalid replay hour");
 if(!Number.isInteger(index)||index<0||index>=person.visits.length)throw RangeError("Invalid encounter");
 const week=person.visits[index][0];
 const services=schedule?.items.map(s=>({name:s.name,site:s.site,start:s.start,finish:s.finish,
    status:hour>=s.finish?"Released":hour>=s.start?"Reporting":hour>=s.eligible?"Queued":"Referral"}))??[];
 const released=services.some(s=>s.name==="Ultrasound"&&s.status==="Released");
 const history=person.visits.slice(0,index+1).map(([w],i)=>({
   week:w,observed:i===index&&!released?null:readScan(person.name,w,metric)??null
 }));
 const anchor=history.findLast(s=>s.observed!==null)??null;
 const prior=history.slice(0,-1).findLast(s=>s.observed!==null);
 // Use the same grid before and after release. Only prior scans and current week set spacing.
 const gap=prior?week-prior.week:0;
 const step=gap>0?([6,5,4].find(n=>gap%n===0)??4):4;
 const forecast=replayServices.scenarios(metric,history,step,person.seed);
 const scanStatus=!schedule?"Unassigned":!released?"Pending":history.at(-1).observed===null?"No recorded value":"Available";
 const revisions=[];
 if(scanStatus==="Available"&&prior){
   const oldHistory=[...history.slice(0,-1),{week,observed:null}];
   const previous=replayServices.scenarios(metric,oldHistory,step,person.seed);
   for(const row of forecast){
     const old=previous.find(r=>r.week===row.week);
     if(old)revisions.push({week:row.week,before:old.center,after:row.center,change:row.center-old.center});
   }
 }
 return {caseName:person.name,seed:person.seed,week,hour,metric,services,scanStatus,history,anchor,step,forecast,revisions};
}
if(typeof module!=="undefined")module.exports={scheduleEncounter,encounterSnapshot};

