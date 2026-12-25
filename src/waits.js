"use strict";
const waitEngine=typeof module==="undefined"?{requestTrials,packStarts}:require("./demand");
function compareWaits(context,report){
 if(!report.plan)return null;
 const {selected,lanes,extra,burstHour,original}=context;
 return waitEngine.requestTrials(selected,lanes,extra,burstHour).map((t,k)=>{
   const rows=[];
   const counts={longer:0,shorter:0,lost:0,gained:0,unchanged:0,stillUnfilled:0};
   for(const p of original){
     const site=p.site,times=t.starts[site],q=report.plan.find(s=>s.site===site);
     const before=waitEngine.packStarts(times,lanes[site],p);
     const after=waitEngine.packStarts(times,lanes[site],q);
     for(const [i,r] of t.requests[site].entries()){
       const old=before[i]??null,next=after[i]??null;
       const change=old===null?(next===null?"stillUnfilled":"gained"):
         next===null?"lost":next>old?"longer":next<old?"shorter":"unchanged";
       counts[change]++;
       rows.push({...r,site,planned:times[i],before:old,after:next,
         beforeWait:old===null?null:old-r.eligible,afterWait:next===null?null:next-r.eligible,change});
     }
   }
   for(const [field,ref] of [["before",report.baseline[k]],["after",report.rows[k]]]){
     if(rows.length!==ref.requests||rows.filter(r=>r[field]===null).length!==ref.unfilled||
       rows.filter(r=>r[field]!==r.planned).length!==ref.missed)throw Error("Request replay disagrees with budget totals.");
   }
   if(report.guardSites&&(counts.longer||counts.lost))throw Error("Site constraint failed request replay.");
   return {label:t.label,counts,rows};
 });
}
if(typeof module!=="undefined")module.exports={compareWaits};
