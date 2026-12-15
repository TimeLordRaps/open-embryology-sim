"use strict";
const surgeModel=typeof module==="undefined"?{capacityOptions,queueSchedule,capacityPlan}:require("./capacity.js");
const compareSchedule=(a,b)=>a.maxLate-b.maxLate||a.cost-b.cost||a.totalElapsed-b.totalElapsed;

// Temporary reservations estimate waiting times. Final schedules always replay eligibility order.
function reservePlans(cases,options,lanes,mode){
 const resources=new Map(),plans=[];
 function nextSlot(item,c){
   const key=item.site+"/"+item.name;
   if(!resources.has(key))resources.set(key,{used:new Map(),next:new Map()});
   const resource=resources.get(key);
   const first=c.arrival+item.ready-item.hours;
   let start=first;
   while(resource.next.has(start))start=resource.next.get(start);
   if(start!==first)resource.next.set(first,start);
   return {resource,start,limit:lanes[item.site],finish:start+item.hours};
 }
 const order=cases.map((_,i)=>i);
 if(mode==="deadline")order.sort((a,b)=>cases[a].arrival+cases[a].deadline-cases[b].arrival-cases[b].deadline||a-b);
 else order.sort((a,b)=>cases[a].arrival-cases[b].arrival||a-b);
 for(const i of order){
   const c=cases[i];
   let best=null;
   for(const plan of options[i]){
     const slots=plan.items.map(item=>nextSlot(item,c));
     const elapsed=Math.max(...slots.map(s=>s.finish))-c.arrival;
     const load=slots.reduce((sum,s)=>sum+s.start-c.arrival,0);
     const candidate={slots,plan,maxLate:mode==="balance"?load:mode==="speed"?elapsed:Math.max(0,elapsed-c.deadline),cost:plan.cost,totalElapsed:elapsed};
     if(!best||compareSchedule(candidate,best)<0)best=candidate;
   }
   plans[i]=best.plan;
   for(const {resource,start,limit} of best.slots){
     const used=(resource.used.get(start)||0)+1;
     resource.used.set(start,used);
     if(used===limit)resource.next.set(start,start+1);
   }
 }
 return plans;
}
// Relax the problem: give each service every affordable site, ignore referral
// delays, and let all requests use the latest due time. Even this pool is finite.
function serviceBounds(cases,options,lanes){
 const demands=new Map();
 cases.forEach((c,i)=>{
   for(const name of c.required){
     if(!demands.has(name))demands.set(name,{name,count:0,first:Infinity,last:0,sites:new Map()});
     const d=demands.get(name);
     d.count++;d.first=Math.min(d.first,c.arrival);d.last=Math.max(d.last,c.arrival+c.deadline);
     for(const p of options[i]){
       const job=p.items.find(j=>j.name===name);
       d.sites.set(job.site,job.hours);
     }
   }
 });
 return Array.from(demands.values(),d=>{
   const slots=extra=>Array.from(d.sites).reduce((sum,[site,hours])=>sum+lanes[site]*Math.max(0,d.last+extra-d.first-hours+1),0);
   let lo=0,hi=1;
   while(slots(hi)<d.count)hi*=2;
   while(lo<hi){
     const mid=Math.floor((lo+hi)/2);
     if(slots(mid)<d.count)lo=mid+1;else hi=mid;
   }
   return {name:d.name,count:d.count,optimisticSlots:slots(0),minLate:Math.max(0,d.count-slots(0)),minWorstDelay:lo};
 });
}
// Each service can appear in multiple plans. Keep one event per case/site/service,
// sorted once, and select events using the active plan bit for that case.
function improveAssignments(cases,options,lanes,initial,protectedIndices){
 const events=[],offsets=new Map();
 let laneCount=0;
 options.forEach((choices,i)=>{
   if(choices.length>31)throw Error("Too many alternatives for compact replay");
   const local=new Map();
   choices.forEach((p,k)=>{
     for(const job of p.items){
       const key=job.site+"/"+job.name;
       if(!offsets.has(key)){
         offsets.set(key,laneCount);
         laneCount+=lanes[job.site];
       }
       if(!local.has(key))local.set(key,{i,mask:0,offset:offsets.get(key),lanes:lanes[job.site],
         eligible:cases[i].arrival+job.ready-job.hours,hours:job.hours});
       local.get(key).mask|=1<<k;
     }
   });
   events.push(...local.values());
 });
 events.sort((a,b)=>a.eligible-b.eligible||a.i-b.i);
 const chosen=initial.map((p,i)=>options[i].indexOf(p));
 const free=new Float64Array(laneCount),finish=new Float64Array(cases.length);
 function score(){
   free.fill(0);finish.fill(0);
   for(const e of events){
     if(!(e.mask & (1<<chosen[e.i])))continue;
     let lane=e.offset;
     for(let l=lane+1;l<e.offset+e.lanes;l++)if(free[l]<free[lane])lane=l;
     const start=Math.max(e.eligible,free[lane]);
     free[lane]=start+1;
     finish[e.i]=Math.max(finish[e.i],start+e.hours);
   }
   let maxLate=0,cost=0,totalElapsed=0,late=0;
   for(let i=0;i<cases.length;i++){
     const elapsed=finish[i]-cases[i].arrival;
     cost+=options[i][chosen[i]].cost;
     totalElapsed+=elapsed;
     maxLate=Math.max(maxLate,elapsed-cases[i].deadline);
     if(elapsed>cases[i].deadline)late++;
   }
   return {maxLate,cost,totalElapsed,late};
 }
 let best=score(),tested=0,accepted=0,pairsTested=0,pairsAccepted=0;
 // Spread the search budget across the whole cohort, starting with delayed cases.
 const order=cases.map((_,i)=>i).sort((a,b)=>
   (finish[b]-cases[b].arrival-cases[b].deadline)-(finish[a]-cases[a].arrival-cases[a].deadline)||a-b);
 const step=Math.max(1,Math.ceil(options.reduce((sum,p)=>sum+p.length-1,0)/1600));
 for(let pass=0;pass<3;pass++){
   const before=accepted;
   for(let j=pass%step;j<order.length&&tested<2400;j+=step){
     const i=order[j],old=chosen[i];
     let winner=old;
     for(let k=0;k<options[i].length&&tested<2400;k++){
       if(k===old)continue;
       chosen[i]=k;
       const trial=score();
       tested++;
       if(protectedIndices.some(n=>finish[n]>cases[n].arrival+cases[n].deadline))continue;
       if(compareSchedule(trial,best)<0){winner=k;best=trial;}
     }
     chosen[i]=winner;
     if(winner!==old)accepted++;
   }
   if(accepted===before&&step===1){
     // Two changes together can release a contested slot when neither change helps alone.
     if(cases.length>32)break;
     let winner=null;
     for(let i=0;i<cases.length&&tested<2400;i++){
       for(let j=i+1;j<cases.length&&tested<2400;j++){
         const left=chosen[i],right=chosen[j];
         for(let k=0;k<options[i].length&&tested<2400;k++){
           if(k===left)continue;
           chosen[i]=k;
           for(let l=0;l<options[j].length&&tested<2400;l++){
             if(l===right)continue;
             chosen[j]=l;
             const trial=score();
             tested++;pairsTested++;
             if(protectedIndices.some(n=>finish[n]>cases[n].arrival+cases[n].deadline))continue;
             if(compareSchedule(trial,best)<0){best=trial;winner={i,j,k,l};}
           }
         }
         chosen[i]=left;chosen[j]=right;
       }
     }
     if(!winner)break;
     chosen[winner.i]=winner.k;chosen[winner.j]=winner.l;
     accepted++;pairsAccepted++;
   }
 }
 return {plans:chosen.map((k,i)=>options[i][k]),best,tested,accepted,pairsTested,pairsAccepted};
}
function surgePlan(input,lookup){
 if(input.protect!==undefined&&typeof input.protect!=="boolean")throw Error("Invalid deadline protection");
 const all=surgeModel.capacityOptions(input,lookup,1000);
 const cases=[],numbers=[],options=[],unavailable=[];
 all.forEach((plans,i)=>{
   if(!plans.length){unavailable.push(i+1);return;}
   cases.push(input.cases[i]);numbers.push(i+1);options.push(plans);
 });
 if(!cases.length)return {unavailable,baseline:null,selected:null,exact:null,comparisons:[]};
 function replay(plans,mode){
   const result=surgeModel.queueSchedule(cases,plans,input.lanes);
   result.mode=mode;
   result.encounters.forEach((c,i)=>{
     c.caseNumber=numbers[i];
     for(const s of c.items)s.caseNumber=numbers[i];
   });
   return result;
 }
 const solo=options.map((plans,i)=>plans.find(p=>p.ready<=cases[i].deadline)??plans.reduce((a,b)=>a.ready<=b.ready?a:b));
 const baseline=replay(solo,"separate");
 const modes=["arrival","deadline","speed","balance"];
 const assignments=[solo,...modes.map(mode=>reservePlans(cases,options,input.lanes,mode))];
 const candidates=[baseline,...modes.map((mode,i)=>replay(assignments[i+1],mode))];
 const prior=candidates.reduce((a,b)=>compareSchedule(a,b)<=0?a:b);
 const protectedIndices=input.protect?prior.encounters.flatMap((c,i)=>c.late?[]:[i]):[];
 const improvement=improveAssignments(cases,options,input.lanes,assignments[candidates.indexOf(prior)],protectedIndices);
 const refined=replay(improvement.plans,"refined");
 if(protectedIndices.some(i=>refined.encounters[i].late))throw Error("Protected deadline missed");
 if(compareSchedule(refined,improvement.best)!==0||refined.late!==improvement.best.late||compareSchedule(refined,prior)>0)
   throw Error("Assignment replay mismatch");
 candidates.push(refined);
 const selected=compareSchedule(refined,prior)<0?refined:prior;
 const summarize=({mode,maxLate,late,cost,totalElapsed})=>({mode,maxLate,late,cost,totalElapsed});
 const exact=input.cases.length<=4&&!unavailable.length?
   summarize({...surgeModel.capacityPlan(input,lookup).best,mode:"exhaustive"}):null;
 const changes=selected.encounters.flatMap((c,i)=>{
   const old=prior.encounters[i];
   const routes=c.items.flatMap((job,j)=>job.site===old.items[j].site?[]:[{service:job.name,from:old.items[j].site,to:job.site}]);
   if(!routes.length&&old.complete===c.complete)return [];
   return [{caseNumber:c.caseNumber,due:c.due,before:old.complete,after:c.complete,costChange:c.cost-old.cost,routes}];
 });
 return {unavailable,search:{prior:summarize(prior),tested:improvement.tested,accepted:improvement.accepted,pairsTested:improvement.pairsTested,pairsAccepted:improvement.pairsAccepted,changes},bounds:serviceBounds(cases,options,input.lanes),baseline,selected,exact,comparisons:candidates.map(summarize)};
}
// Preserve the original denominator even when a site has no feasible assignment.
function surgeAccessByOrigin(input,out){
 const missing=new Set(out.unavailable),groups=new Map();
 const valid=n=>Number.isInteger(n)&&n>=1&&n<=input.cases.length;
 if(missing.size!==out.unavailable.length||out.unavailable.some(n=>!valid(n)))throw Error("Invalid exclusions");
 function outcomes(schedule){
   const result=new Map();
   for(const c of schedule?.encounters??[]){
     const n=c.caseNumber;
     if(!valid(n)||missing.has(n)||result.has(n))throw Error("Invalid encounter identity");
     const original=input.cases[n-1];
     if(c.arrival!==original.arrival||c.due!==original.arrival+original.deadline||
        !Number.isFinite(c.complete)||c.complete<c.arrival)throw Error("Invalid encounter timing");
     result.set(n,c.complete<=c.due);
   }
   if(result.size+missing.size!==input.cases.length)throw Error("Incomplete assignment accounting");
   return result;
 }
 const before=outcomes(out.baseline),after=outcomes(out.selected);
 input.cases.forEach(({origin},i)=>{
   if(!groups.has(origin))groups.set(origin,{origin,total:0,baselineOnTime:0,onTime:0,late:0,unassigned:0});
   const row=groups.get(origin);
   row.total++;
   if(missing.has(i+1)){row.unassigned++;return}
   if(before.get(i+1))row.baselineOnTime++;
   if(after.get(i+1))row.onTime++;else row.late++;
 });
 return [...groups.values()];
}
// Hold routes fixed and remove waits first, then referral overhead.
// Parallel reports can change which service determines completion at each step.
function surgeLateHours(encounter){
 const {items,arrival,due,complete}=encounter;
 if(!items.length||![arrival,due,complete].every(Number.isSafeInteger)||due<arrival||
    items.some(j=>![j.eligible,j.start,j.hours,j.finish].every(Number.isSafeInteger)||
      j.eligible<arrival||j.start<j.eligible||j.hours<0||j.finish!==j.start+j.hours)||
    complete!==Math.max(...items.map(j=>j.finish)))throw Error("Inconsistent service timing");
 const late=finish=>Math.max(0,finish-due);
 const total=late(complete);
 const withoutWait=late(Math.max(...items.map(j=>j.eligible+j.hours)));
 const reporting=late(arrival+Math.max(...items.map(j=>j.hours)));
 // Remove referral time while preserving each observed wait duration.
 // This decomposition does not reassign jobs or rebuild the queue.
 const withoutReferral=late(Math.max(...items.map(j=>arrival+(j.start-j.eligible)+j.hours)));
 const referralFirst={queue:withoutReferral-reporting,referral:total-withoutReferral};
 return {total,queue:total-withoutWait,referral:withoutWait-reporting,reporting,referralFirst};
}
// Compare selected schedules under identical arrivals, budgets and deadlines.
function pairedSurge(input,lookup,outage,starts,delay=input.delay){
 const lanes=Object.fromEntries(Object.keys(input.lanes).map(site=>[site,starts]));
 function run(settings){
   const result=surgePlan(settings,lookup);
   const sites=surgeAccessByOrigin(settings,result);
   const status=settings.cases.map(()=>"unassigned");
   for(const job of result.selected?.encounters??[])
     status[job.caseNumber-1]=job.complete<=job.due?"on time":"late";
   const lateHours=(result.selected?.encounters??[]).filter(c=>c.complete>c.due).map(c=>({
     request:c.caseNumber,origin:settings.cases[c.caseNumber-1].origin,...surgeLateHours(c)
   }));
   return {sites,status,lateHours,assigned:result.selected?.encounters??[]};
 }
 const current=run(input),alternative=run({...input,outage,lanes,delay});
 let delayReplay=null;
 if(outage===input.outage&&Object.keys(lanes).every(k=>lanes[k]===input.lanes[k])){
   // Delay changes eligibility but never cost or route availability.
   const delta=delay-input.delay;
   const cases=current.assigned.map(c=>input.cases[c.caseNumber-1]);
   const plans=current.assigned.map((c,i)=>({...c,items:c.items.map(j=>({
     ...j,ready:j.ready+(j.site===cases[i].origin?0:delta)
   }))}));
   const replay=surgeModel.queueSchedule(cases,plans,lanes);
   // Start from the original routes at the new delay, including only assigned cases.
   const options=cases.length?surgeModel.capacityOptions({...input,cases,delay},lookup,1000):[];
   const initial=plans.map((plan,i)=>{
     const match=options[i].find(p=>p.items.every((job,j)=>job.name===plan.items[j].name&&
       job.site===plan.items[j].site&&job.ready===plan.items[j].ready));
     if(!match)throw Error("Original route unavailable at new delay");
     return match;
   });
   const keep=replay.encounters.flatMap((c,i)=>c.late?[]:[i]);
   const search=improveAssignments(cases,options,lanes,initial,keep);
   const guarded=surgeModel.queueSchedule(cases,search.plans,lanes);
   if(keep.some(i=>guarded.encounters[i].late)||compareSchedule(guarded,replay)>0||
      compareSchedule(guarded,search.best)!==0||guarded.late!==search.best.late)
     throw Error("Deadline protection replay mismatch");
   const replanned=new Map(alternative.assigned.map(c=>[c.caseNumber,c]));
   if(replanned.size!==cases.length)throw Error("Assignment count changed under delay alone");
   delayReplay=current.assigned.map((c,i)=>{
     const next=replanned.get(c.caseNumber);
     if(!next)throw Error("Assignment changed under delay alone");
     const frozen=Math.max(...plans[i].items.map(j=>c.arrival+j.ready+j.wait));
     return {request:c.caseNumber,origin:cases[i].origin,due:c.due,current:c.complete,
       rerouted:c.items.some(job=>next.items.find(item=>item.name===job.name).site!==job.site),
       arrival:c.arrival,originalCost:c.cost,replannedCost:next.cost,protectedCost:guarded.encounters[i].cost,
       protectedFinish:guarded.encounters[i].complete,
       protectedSites:search.plans[i].items.map(j=>({service:j.name,site:j.site})),
       fixedWait:frozen,requeued:replay.encounters[i].complete,replanned:next.complete};
   });
 }
 const transitions=new Map();
 input.cases.forEach(({origin},i)=>{
   const before=current.status[i],after=alternative.status[i],key=JSON.stringify([origin,before,after]);
   if(!transitions.has(key))transitions.set(key,{origin,before,after,requests:[]});
   transitions.get(key).requests.push(i+1);
 });
 const routeImpact=delayReplay===null?null:current.sites.map(({origin,total,unassigned})=>{
   const rows=delayReplay.filter(r=>r.origin===origin);
   if(rows.length+unassigned!==total)throw Error("Missing referral replay requests");
   const hours=key=>rows.reduce((sum,r)=>sum+Math.max(0,r[key]-r.due),0);
   const crossing=late=>rows.filter(r=>(r.replanned>r.due)===late&&(r.requeued>r.due)!==late)
     .map(({request,rerouted})=>({request,rerouted}));
   return {origin,total,unassigned,protectedHours:hours("protectedFinish"),
     recovered:rows.filter(r=>r.requeued>r.due&&r.protectedFinish<=r.due).map(r=>r.request),
     originalHours:hours("requeued"),replannedHours:hours("replanned"),
     newlyLate:crossing(true),newlyOnTime:crossing(false)};
 });
 // Empty cohorts have no observed worst delay, even when aggregate expenditure is zero.
 const delayMetrics=delayReplay===null?null:{};
 if(delayReplay)for(const method of ["current","fixedWait","requeued","replanned","protectedFinish"]){
   const costKey=method==="protectedFinish"?"protectedCost":method==="replanned"?"replannedCost":"originalCost";
   const totals={assigned:delayReplay.length,late:0,lateHours:0,worstHours:delayReplay.length?0:null,cost:0,elapsedHours:0};
   for(const row of delayReplay){
     const excess=Math.max(0,row[method]-row.due);
     if(excess>0)totals.late++;
     totals.lateHours+=excess;
     totals.worstHours=Math.max(totals.worstHours,excess);
     totals.cost+=row[costKey];
     totals.elapsedHours+=row[method]-row.arrival;
   }
   delayMetrics[method]=totals;
 }
 return {outage,lanes,delay,delayReplay,delayMetrics,routeImpact,current:current.sites,alternative:alternative.sites,lateHours:{current:current.lateHours,alternative:alternative.lateHours},transitions:[...transitions.values()]};
}
if(typeof module!=="undefined")module.exports={surgePlan,compareSchedule,surgeAccessByOrigin,pairedSurge,surgeLateHours};






