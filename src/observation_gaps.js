"use strict";
// All times internal to this comparison are elapsed hours from day zero.
function observationGaps(c,mode,day,hour,lag,second,blood){
 if(!["same","rotate","once"].includes(mode)||!Number.isInteger(day)||day<42||day>120||
    !Number.isInteger(hour)||hour<0||hour>23||![0,3,14].includes(lag)||
    !["off","0","3","14"].includes(second)||blood.length!==2)throw RangeError("Invalid observation review");
 const now=24*day+hour,offer=c.offers[mode];
 const seen=offer&&offer.day<=day;
 const first=seen&&offer.accepted?24*(offer.day+lag):null;
 const next=second==="off"?null:24*(84+Number(second));
 const reports=[];
 function add(label,start,release,status){
   const due=now>=start,available=due&&release!==null&&release<=now;
   if(release!==null&&(!Number.isSafeInteger(release)||release<start))throw RangeError("Invalid release");
   const wait=due?(available?release:now)-start:0;
   reports.push({label,due,available,wait,status:!due?"Not due":available?"Available":status});
 }
 add("Week 24 ultrasound",42*24,first,!seen?"Awaiting return":offer.accepted?"Pending":"Missed offer");
 add("Week 30 ultrasound",84*24,next,second==="off"?"Unavailable":"Pending");
 for(const [i,r] of blood.entries()){
   const start=(i===0?42:98)*24;
   const reported=r.observed!==null;
   if(reported&&(!Number.isSafeInteger(r.release)||start+r.release>now))throw RangeError("Premature blood report");
   add(i===0?"Week 24 blood":"Week 32 blood",start,reported?start+r.release:null,r.status);
 }
 const scanGap=reports.slice(0,2).some(r=>r.due&&!r.available);
 const bloodGap=reports.slice(2).some(r=>r.due&&!r.available);
 return {reports,scanGap,bloodGap,wait:reports.reduce((n,r)=>n+r.wait,0)};
}
if(typeof module!=="undefined")module.exports={observationGaps};
