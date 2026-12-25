"use strict";
// Rebuild only blood count queues. The original routing is held fixed.
function demandTrials(schedule,lanes,extra,burstHour){
 return requestTrials(schedule,lanes,extra,burstHour).map(({label,starts})=>({label,starts}));
}
function requestTrials(schedule,lanes,extra,burstHour,simultaneous=false){
 if(!Number.isInteger(extra)||extra<0||extra>500||!Number.isInteger(burstHour)||burstHour<0||burstHour>168)
   throw RangeError("Use 0 to 500 additional requests and a whole hour from 0 to 168.");
 const sites=["Harbor","Valley","Ridge"];
 const planned=Object.fromEntries(sites.map(site=>[site,[]]));
 for(const c of schedule.encounters){
   const job=c.items.find(j=>j.name==="Blood count");
   planned[job.site].push({eligible:job.eligible,arrival:c.arrival,caseNumber:c.caseNumber});
 }
 function trial(label,early,burst){
   const starts={},requests={};
   for(const site of sites){
     const queue=planned[site].map(j=>({caseNumber:j.caseNumber,
       eligible:j.eligible-(early?Math.min(6,j.arrival):0)}));
     if(Array.isArray(burst)?burst.includes(site):site===burst)for(let i=0;i<extra;i++)queue.push({burstNumber:i+1,eligible:burstHour});
     queue.sort((a,b)=>a.eligible-b.eligible||
       (a.caseNumber??Number.MAX_SAFE_INTEGER)-(b.caseNumber??Number.MAX_SAFE_INTEGER)||(a.burstNumber??0)-(b.burstNumber??0));
     requests[site]=queue;
     const times=queue.map(j=>j.eligible);
     const limit=lanes[site];
     if(!Number.isInteger(limit)||limit<1)throw Error("Invalid hourly capacity.");
     for(let i=limit;i<times.length;i++)times[i]=Math.max(times[i],times[i-limit]+1);
     starts[site]=times;
   }
   return {label,starts,requests};
 }
 const trials=[trial("Scheduled",false,null),trial("Earlier arrivals",true,null)];
 if(extra)for(const site of sites)if(planned[site].length){
   trials.push(trial(site+" burst",false,site),trial(site+" burst + earlier arrivals",true,site));
 }
 if(simultaneous&&extra){
   const active=sites.filter(site=>planned[site].length);
   for(let mask=1;mask<(1<<active.length);mask++){
     const selected=active.filter((_,i)=>mask&(1<<i));
     if(selected.length<2)continue;
     const name=selected.join(" + ")+" burst";
     trials.push(trial(name,false,selected),trial(name+" + earlier arrivals",true,selected));
   }
 }
 return trials;
}
// A single inventory and shipment decision must serve every listed scenario.
// Site maxima need not occur together because shipped stock cannot be reassigned.
function fixedSupplyComparison(trials,ledger,depot,lanes){
 const limits=ledger.map(s=>{
   const demand=trials.map(t=>t.starts[s.site]);
   const peak=Math.max(...demand.map(a=>a.length));
   const early=Math.max(...demand.map(a=>a.filter(t=>t<s.arrival).length));
   return {site:s.site,arrival:s.arrival,peak,early,maxUseful:Math.min(s.capacity,peak-early)};
 });
 let free=depot;
 for(const s of [...limits].sort((a,b)=>a.arrival-b.arrival)){
   s.ship=Math.min(s.maxUseful,free);
   free-=s.ship;
   s.opening=s.peak-s.ship;
 }
 const original=ledger.map(({site,opening,ship,arrival})=>({site,opening,ship,arrival}));
 const openingTotal=limits.reduce((sum,s)=>sum+s.opening,0);
 return {original,proposed:limits,openingTotal,depotRemaining:free,current:scoreFixedPlan(trials,lanes,original),protected:scoreFixedPlan(trials,lanes,limits)};
}
function scoreFixedPlan(trials,lanes,plan){
   return trials.map(t=>{
     let requests=0,missed=0,unfilled=0,unused=0;
     for(const p of plan){
       const times=t.starts[p.site];
       requests+=times.length;
       const supplied=p.opening+p.ship;
       unfilled+=Math.max(0,times.length-supplied);
       unused+=Math.max(0,supplied-times.length);
       const actual=packStarts(times,lanes[p.site],p);
       missed+=times.length-actual.length;
       for(let i=0;i<actual.length;i++)if(actual[i]>times[i])missed++;
     }
     return {label:t.label,requests,missed,unfilled,unused};
   });
 }
// The filled prefix retains queue order. The remaining requests have no start.
function packStarts(times,limit,p){
 const actual=[];
 for(let i=0;i<Math.min(times.length,p.opening+p.ship);i++){
   const slot=i>=limit?actual[i-limit]+1:0;
   actual.push(Math.max(times[i],slot,i<p.opening?0:p.arrival));
 }
 return actual;
}
if(typeof module!=="undefined")module.exports={burstRisk,demandTrials,requestTrials,packStarts,fixedSupplyComparison,scoreFixedPlan};

// Combine site-local queues only while shipments, routing and lanes are fixed.
function burstRisk(trials,data,lanes,chance,shared){
 if(![chance,shared].every(x=>Number.isInteger(x)&&x>=0&&x<=100))
   throw RangeError("Enter whole percentages from 0 through 100.");
 const sites=data.original.map(p=>p.site).filter(site=>trials[0].starts[site].length);
 const rows=[],scale=100**(sites.length+1);
 for(const offset of [0,1]){
   const base=trials[offset],arrivals=base.label;
   const bursts=sites.map(site=>trials.find(t=>t.label===site+" burst"+(offset?" + earlier arrivals":""))??base);
   const joint=Array.from({length:2**sites.length},(_,mask)=>{
     const starts={...base.starts},active=[];
     for(const [i,site] of sites.entries())if(mask&(1<<i)){
       starts[site]=bursts[i].starts[site];
       active.push(site);
     }
     return {label:active.join(", "),starts};
   });
   for(const [stock,plan] of [["Current",data.original],["Fixed split",data.proposed]]){
     const scores=scoreFixedPlan(joint,lanes,plan);
     for(const [draw,mix] of [["Independent",0],["Selected",shared]]){
       const outcomes=scores.map(({label,missed,unfilled},mask)=>{
         const n=sites.length,k=sites.filter((_,i)=>mask&(1<<i)).length;
         const separate=chance**k*(100-chance)**(n-k);
         const common=n===0?1:(k===0?100-chance:k===n?chance:0)*100**(n-1);
         return {sites:label,missed,unfilled,mass:(100-mix)*separate+mix*common};
       }).sort((a,b)=>a.missed-b.missed);
       let cumulative=0,mean=0,any=0,p95;
       for(const x of outcomes){
         cumulative+=x.mass;
         if(cumulative>=scale*95/100&&p95===undefined)p95=x.missed;
         mean+=x.mass*x.missed;
         if(x.missed)any+=x.mass;
       }
       rows.push({arrivals,stock,draw,mean:mean/scale,any:any/scale,p95,outcomes});
     }
   }
 }
 return {chance,shared,sites,scale,rows};
}
