"use strict";
const restoreSource=typeof module==="undefined"?restoreVisit:require("./continuity").restoreVisit;

// Only scheduled weeks are needed from the future. No target readings enter this function.
function futureChoices(source,weeks){
 const latest=source.review.issued.at(-1);
 if(!latest||latest.released>source.absoluteHour)return [];
 const choices=[];
 for(const week of weeks){
   if(week*168<=source.absoluteHour)continue;
   for(const grid of latest.grids){
     const point=grid.points.find(p=>p.week===week);
     if(point)choices.push({anchor:latest.week,release:latest.released,step:grid.step,
       spacing:grid.step===latest.primary?"Main":"Alternate",...point});
   }
 }
 return choices;
}
function saveProjection(source,weeks,week,step){
 const target=futureChoices(source,weeks).find(p=>p.week===week&&p.step===step);
 if(!target)throw Error("No eligible projection for this scheduled week and spacing.");
 return {format:"fictional-forecast-1",unit:"millimetres",source:structuredClone(source),target};
}
function readProjection(raw,people,metrics,reader){
 const file=JSON.parse(raw);
 if(file?.format!=="fictional-forecast-1"||file.source?.version!=="0.14.0")
   throw Error("Expected a fictional forecast file.");
 const source=restoreSource(JSON.stringify(file.source),people,metrics,reader);
 const person=people.find(p=>p.name===source.snapshot.caseName);
 const restored=saveProjection(source,person.visits.map(v=>v[0]),file.target.week,file.target.step);
 if(JSON.stringify(file)!==JSON.stringify(restored))throw Error("Forecast failed local replay.");
 return restored;
}
function compareProjection(file,live){
 const {source,target}=file;
 if(source.snapshot.caseName!==live.snapshot.caseName||source.snapshot.metric!==live.snapshot.metric)
   return {status:"Different case or measurement"};
 if(live.absoluteHour<source.absoluteHour)return {status:"Before saved forecast"};
 const changed=source.plans.some((p,i)=>JSON.stringify(p)!==JSON.stringify(live.plans[i]));
 const differs=(oldRows,newRows)=>oldRows.some((r,i)=>{
   const row=newRows[i];
   return !row||r.week!==row.week||r.release!==row.release||
     (r.release!==null&&r.release<=source.absoluteHour&&r.observed!==row.observed);
 });
 if(changed||source.snapshot.seed!==live.snapshot.seed||
    differs(source.timeline,live.timeline)||differs(source.maternal.rows,live.maternal.rows))
   return {status:"Source history changed"};
 const row=live.timeline.find(r=>r.week===target.week);
 if(!row)return {status:"Awaiting target visit"};
 if(row.release===null)return {status:"Unassigned"};
 if(row.release>live.absoluteHour)return {status:"Pending"};
 if(row.status!=="Available"||!Number.isFinite(row.observed))return {status:"No recorded value"};
 const error=row.observed-target.center;
 return {status:"Scored",released:row.release,observed:row.observed,error,absoluteError:Math.abs(error),
   inside:row.observed>=target.low&&row.observed<=target.high};
}
if(typeof module!=="undefined")module.exports={futureChoices,saveProjection,readProjection,compareProjection};
