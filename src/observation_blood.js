"use strict";
// Each trial and collection wave starts an independent fictional supply ledger.
function bloodWave(cases,week,opening,depot,dispatch){
 if(![24,32].includes(week))throw RangeError("Unsupported collection week");
 const sites=["Harbor","Valley","Ridge"],lanes={Harbor:1,Valley:1,Ridge:1};
 const groups=new Map(),result=[];
 const keys=new Set();
 cases.forEach((c,index)=>{
   const key=[c.site,c.trial,c.cohort,c.planned].join("/");
   if(keys.has(key))throw Error("Duplicate synthetic request");
   keys.add(key);
   if(!groups.has(c.trial))groups.set(c.trial,[]);
   groups.get(c.trial).push({c,index});
 });
 for(const group of groups.values()){
   group.sort((a,b)=>a.c.site-b.c.site||a.c.cohort-b.c.cohort||a.c.planned-b.c.planned);
   const next=[0,0,0];
   const encounters=group.map(({c},position)=>{
     const route=(c.site+c.cohort)%3,site=sites[route],start=next[route]++,hours=[8,36,4][route];
     return {caseNumber:position+1,due:48,complete:start+hours,items:[{name:"Blood count",site,eligible:0,start,hours,finish:start+hours}]};
   });
   const supply=supplyReplay({encounters},lanes,{opening,depot,dispatch});
   for(const job of encounters){
     const i=group[job.caseNumber-1].index;
     result[i]={week,number:job.caseNumber,job:job.items[0],supply};
   }
 }
 return result;
}
// Stable fictional variation keyed only by request identity and component.
function caseReading(c,week,mode){
 if(![24,32].includes(week)||!["shared","case"].includes(mode))throw RangeError("Invalid fixture");
 const base=readMaternal("Clover",week);
 if(mode==="shared")return base;
 const identity=[c.site,c.trial,c.cohort,c.planned];
 if(!identity.every(Number.isSafeInteger))throw RangeError("Invalid case identity");
 function offset(tag,radius){
   let h=2166136261;
   for(const ch of [...identity,tag].join("/"))h=Math.imul(h^ch.charCodeAt(0),16777619);
   return (h>>>0)%(2*radius+1)-radius;
 }
 return base+offset("level",9)+offset(week,4);
}
function pairedChange(first,second,error){
 if(![0,1,3,5].includes(error))throw RangeError("Invalid error bound");
 for(const x of [first,second])if(x!==null&&(!Number.isFinite(x)||x<0))throw RangeError("Invalid reading");
 if(first===null||second===null)return null;
 const difference=second-first;
 return {difference,low:Math.max(0,second-error)-(first+error),high:second+error-Math.max(0,first-error)};
}
function bloodAt(entry,day,hour,reader=readMaternal){
 if(!Number.isInteger(day)||day<42||day>120||!Number.isInteger(hour)||hour<0||hour>23)throw RangeError("Invalid review time");
 const {week,number,job,supply}=entry;
 const elapsed=(day-(week-18)*7)*24+hour;
 if(elapsed<0)return {status:"Not collected",observed:null,site:job.site,release:null};
 return individualBlood({choice:{number,name:"Clover",hour:elapsed},arrival:0,
   selected:{site:job.site,snapshot:{week,services:[job]}}},supply,reader);
}
if(typeof module!=="undefined"){
 var {readMaternal}=require("./maternal");
 var {individualBlood}=require("./individual_blood");
 var {supplyReplay}=require("./supply_replay");
 module.exports={bloodWave,bloodAt,caseReading,pairedChange};
}
