"use strict";
const reviewProjections=typeof module==="undefined"?forecastReview:require("./forecast_review").forecastReview;
const visitEngine=typeof module==="undefined"?{scheduleEncounter,encounterSnapshot}:require("./encounter.js");
const bloodHistory=typeof module==="undefined"?maternalHistory:require("./maternal").maternalHistory;
const firstPlan={mode:"best",origin:"Harbor",count:3,starts:1,outage:null,budget:40,hold:0,bloodHold:0};
const allowedPlans={
 mode:["best","queued"],origin:["Harbor","Valley","Ridge"],count:[1,2,3,4],starts:[1,2,3],
 outage:[null,"Harbor","Valley","Ridge"],budget:[0,25,40,60],hold:[0,4,6,8,10,12],bloodHold:[0,6,12,24,48]
};
const visitCache=new Map();
function scheduledVisit(config){
 if(!config||Object.keys(config).length!==Object.keys(allowedPlans).length||
   Object.entries(allowedPlans).some(([k,allowed])=>!Object.hasOwn(config,k)||!allowed.includes(config[k])))
   throw Error("Invalid visit settings");
 const {origin,count,starts,outage,budget}=config;
 const request={origin,count,starts,outage,budget,deadline:24,delay:0};
 const key=JSON.stringify(request);
 if(!visitCache.has(key)){
   if(visitCache.size>=24)visitCache.delete(visitCache.keys().next().value);
   visitCache.set(key,visitEngine.scheduleEncounter(request));
 }
 return visitCache.get(key);
}
// All release times are measured from gestational week zero using seven-day weeks.
// The artificial hold affects report visibility only, never resource occupancy.
function scanTimeline(person,index,metric,now,plans,reader){
 return person.visits.slice(0,index+1).map(([week],i)=>{
   const config=plans[i],scheduled=scheduledVisit(config)[config.mode];
   const scan=scheduled?.items.find(r=>r.name==="Ultrasound");
   const release=scan?week*168+scan.finish+config.hold*168:null;
   const observed=release!==null&&release<=now?reader(person.name,week,metric)??null:null;
   const status=release===null?"Unassigned":release>now?"Pending":observed===null?"No recorded value":"Available";
   return {week,release,observed,status};
 });
}
// An older result arriving after the current scan cannot change the grid
// or revisions already issued when that scan became available.
function preserveReleaseGrid(snapshot,timeline,person,index,metric,hour,selected){
 const last=timeline.at(-1);
 if(last.status==="Available"&&timeline.slice(0,-1).some(r=>r.observed!==null&&r.release>=last.release)){
   const atRelease=visitEngine.encounterSnapshot(person,index,metric,hour,selected,(_,week)=>{
     const r=timeline.find(row=>row.week===week);
     return r.week===last.week||r.release<last.release?r.observed:null;
   });
   snapshot.revisions=atRelease.revisions;
   snapshot.step=atRelease.step;
   snapshot.forecast=atRelease.forecast;
 }
}
function visitRecord(person,index,metric,hour,plans,reader,bloodReader){
 if(!Number.isInteger(index)||index<0||index>=person.visits.length||plans.length<=index||
    !Number.isInteger(hour)||hour<0||hour>48)throw Error("Invalid replay position");
 const now=person.visits[index][0]*168+hour;
 const timeline=scanTimeline(person,index,metric,now,plans,reader);
 const current=plans[index],schedules=scheduledVisit(current);
 const selected=schedules[current.mode];
 const snapshot=visitEngine.encounterSnapshot(person,index,metric,hour,selected,(_,week)=>timeline.find(r=>r.week===week).observed);
 const last=timeline.at(-1);
 snapshot.scanStatus=last.status;
 const scan=snapshot.services.find(s=>s.name==="Ultrasound");
 if(scan&&scan.status==="Released"&&last.status==="Pending")scan.status="Report held";
 // A later release of an older result cannot retrospectively inform the before/after comparison.
 preserveReleaseGrid(snapshot,timeline,person,index,metric,hour,selected);
 const maternal=bloodHistory(person,index,now,plans,scheduledVisit,bloodReader);
 const count=snapshot.services.find(s=>s.name==="Blood count");
 if(count?.status==="Released"&&maternal.rows.at(-1).status==="Pending")count.status="Report held";
 return {version:"0.14.0",scope:"Fictional visit replay",plans:plans.slice(0,index+1).map(p=>({...p})),
   index,absoluteHour:now,timeline,snapshot,maternal,review:reviewProjections(timeline,metric,person.seed,now)};
}
function restoreVisit(raw,people,metrics,reader){
 const saved=JSON.parse(raw);
 const person=people.find(p=>p.name===saved?.snapshot?.caseName);
 const legacy=saved?.version==="0.12.0";
 if(!person||(!legacy&&!["0.13.0","0.14.0"].includes(saved.version))||!metrics.includes(saved.snapshot.metric)||
   !Array.isArray(saved.plans)||saved.plans.length!==saved.index+1)
   throw Error("Expected a version 0.12.0, 0.13.0 or 0.14.0 fictional visit snapshot.");
 const plans=legacy?saved.plans.map(p=>({...p,bloodHold:0})):saved.plans;
 const computed=visitRecord(person,saved.index,saved.snapshot.metric,saved.snapshot.hour,plans,reader);
 const comparison=structuredClone(computed);
 if(saved.version!=="0.14.0"){
   delete comparison.review;
   comparison.version=saved.version;
 }
 if(legacy){
   delete comparison.maternal;
   comparison.version="0.12.0";
   for(const plan of comparison.plans)delete plan.bloodHold;
 }
 if(JSON.stringify(saved)!==JSON.stringify(comparison))throw Error("Snapshot differs from local replay. Current case retained.");
 return computed;
}
if(typeof module!=="undefined")module.exports={visitRecord,restoreVisit,firstPlan,scanTimeline,preserveReleaseGrid,scheduledVisit};
