"use strict";
// Table 3, exact weeks 14–40. Columns are the 10th, 50th and 90th percentiles.
const maternalSource="https://pmc.ncbi.nlm.nih.gov/articles/PMC7788439/#tbl0003";
const maternalReference=[
 [108,121,135],[108,121,134],[107,121,134],[107,120,133],[106,120,133],
 [106,119,132],[105,118,132],[104,118,131],[104,117,131],[103,117,131],
 [103,117,130],[102,116,130],[102,116,129],[102,115,129],[101,115,129],
 [101,115,129],[101,115,129],[101,115,129],[101,115,129],[101,115,129],
 [101,115,129],[101,115,129],[101,116,130],[102,116,130],[103,117,131],
 [103,118,132],[104,119,133]
];
// Invented observations for the replay only. No clinical record is read.
function readMaternal(name,week){
 const examples={Aster:{12:125,20:121,30:118},Clover:{18:123,24:114,32:116}};
 return examples[name]?.[week]??null;
}
function maternalHistory(person,index,now,plans,getSchedule,read=readMaternal){
 const rows=person.visits.slice(0,index+1).map(([week],i)=>{
   const config=plans[i];
   const service=getSchedule(config)[config.mode]?.items.find(item=>item.name==="Blood count");
   const release=service?week*168+service.finish+config.bloodHold:null;
   const observed=release!==null&&release<=now?read(person.name,week)??null:null;
   if(observed!==null&&(!Number.isFinite(observed)||observed<0))throw Error("Invalid fictional concentration");
   const status=release===null?"Unassigned":release>now?"Pending":observed===null?"No recorded value":"Available";
   const reference=maternalReference[week-14]?.slice()??null;
   return {week,release,observed,status,reference};
 });
 return {subject:"Maternal",measurement:"Hemoglobin",unit:"grams per litre",source:maternalSource,
   percentiles:[10,50,90],rows};
}
if(typeof module!=="undefined")module.exports={maternalHistory,maternalReference,maternalSource,readMaternal};
