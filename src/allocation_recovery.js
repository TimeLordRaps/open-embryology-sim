"use strict";
const {setup}=require("./cohort_calibration");
const {profileReport}=require("./allocation_staffing");
const {scannerStudy}=require("./scanner_cohort");
const {jointBatch,jointCohortData}=require("./joint_cohort");
const {jointUpdate}=require("./joint_update");

function buildRecovery(groups){
 const {report}=setup();
 const profiles=Object.fromEntries(["earlier","later"].map(key=>[key,profileReport(report,key)]));
 const history=new Map();
 return groups.map(({block,batch,profile,shift,rows})=>rows.map((row,i)=>{
   const {weeks,inputs:base}=profiles[profile].schedules[0].results[i].study;
   const inputs={...base,block,batch,reportWeeks:undefined};
   if(jointBatch(inputs.seed,batch,block).seed!==row.seed||inputs.noiseStream!==i)
     throw Error("Case seed mismatch");
   const key=[block,batch,i].join("/");
   if(!history.has(key)){
     const read=noiseStream=>scannerStudy({...inputs,noiseStream}).example.revisions.at(-1).visible;
     const seeds=jointBatch(inputs.seed,batch,block);
     const noiseSeed=(seeds.noiseSeed+Math.imul(i+16,0x27d4eb2d))>>>0;
     const {model,reading}=jointCohortData({...inputs,...seeds,scannerModel:undefined,
       now:inputs.anchor.week,actualNoise:inputs.noise,actualPersistence:inputs.persistence,noiseSeed});
     const third=model.paths[0][2];
     const check=scannerStudy({...inputs,noiseStream:i}).example;
     if(third.some((x,j)=>x!==check.outcome[j]))throw Error("Follow-up path mismatch");
     history.set(key,{original:check.revisions.at(-1).visible,repeat:read(i+8)[1],follow:third.map(reading)});
   }
   const {original,repeat,follow}=history.get(key);
   if(original[1].some((x,j)=>x+shift!==row.observed[j]||repeat[j]!==row.separate[j]||repeat[j]+shift!==row.shared[j]))
     throw Error("Case reading mismatch");
   function project(sizes,later=false){
     const scans=[inputs.anchor,{week:weeks[0],sizes:original[0]},{week:weeks[1],sizes}];
     const scannerModel={...inputs.scannerModel,scanners:[...inputs.scannerModel.scanners]};
     if(later){
       scans.push({week:weeks[2],sizes:follow});
       scannerModel.scanners.push(2);
     }
     const result=jointUpdate({...inputs,scannerModel,scans,now:weeks[later?2:1],partial:true}).scannerForecast;
     if(result.status!=="AVAILABLE"||!result.future.length)throw Error("Missing scanner forecast");
     return result.future;
   }
   return {seed:row.seed,week:weeks[1],visit:weeks[2],
     later:{follow,original:project(row.observed,true),separate:project(row.separate,true),shared:project(row.shared,true)},
     original:project(row.observed),separate:project(row.separate),shared:project(row.shared)};
 }));
}

// Substitute the same-visit reading only when its report has arrived.
function reviewProjection(record,c,mode,cutoff){
 if(!["separate","shared"].includes(mode)||!Number.isInteger(cutoff)||cutoff<c.day)
   throw RangeError("Invalid projection review");
 if(c.booked&&(!Number.isInteger(c.release)||c.release<c.day))throw Error("Missing release date");
 const status=!c.booked?"Not booked":c.release>cutoff?"Pending":"Available";
 return {status,original:record.original,alternative:status==="Available"?record[mode]:null};
}
function followupProjection(record,c,mode,daysAfter,lag){
 if(!Number.isInteger(daysAfter)||daysAfter<0||daysAfter>6||
   !(lag===null||Number.isInteger(lag)&&lag>=0&&lag<=6))throw RangeError("Invalid follow-up timing");
 const cutoff=c.day+7*(record.visit-record.week)+daysAfter;
 const before=reviewProjection(record,c,mode,cutoff);
 const status=lag===null?"Missing":daysAfter<lag?"Pending":"Available";
 if(status!=="Available")return {before,status,after:null};
 const after=reviewProjection(record.later,c,mode,cutoff);
 return {before,status,after,readings:record.later.follow};
}
module.exports={buildRecovery,reviewProjection,followupProjection};
if(require.main===module)process.stdout.write(JSON.stringify(buildRecovery(require("../fixtures/allocation_capacity.json").groups)));
