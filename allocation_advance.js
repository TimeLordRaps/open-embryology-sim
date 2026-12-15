"use strict";
const {weekly,catalogOrder}=require("./allocation_weekly");
const {setup}=require("./cohort_calibration");
const {priceReservations,replayReservations}=require("./shared_pregnancies");
const {forecast}=require("./allocation_steps");

function assess(replay){
 const outcomes=[];
 for(const scan of replay.scans){
   if(scan.surge===null)continue;
   const counts=replay.cases.map((c,i)=>scan.releases[i].flat().filter(w=>w!==null&&w<=c.due).length);
   const readings=counts.reduce((a,b)=>a+b,0);
   for(const lab of replay.labs){
     if(lab.pause===null)continue;
     const blood=replay.cases.map((c,i)=>lab.first[i]!==null&&lab.first[i]<=c.due);
     const served=replay.cases.filter((_,i)=>blood[i]&&counts[i]).map(c=>c.name);
     outcomes.push({surge:scan.surge,pause:lab.pause,readings,blood:blood.filter(Boolean).length,both:served.length,served});
   }
 }
 const witness=outcomes.reduce((a,b)=>b.both<a.both||b.both===a.both&&b.readings<a.readings?b:a);
 const always=witness.served.filter(n=>outcomes.every(o=>o.served.includes(n)));
 return {totalAccess:outcomes.reduce((n,o)=>n+o.both,0),order:replay.selection.order,plan:replay.plan,both:witness.both,always,witness,outcomes,
   readings:Math.min(...outcomes.map(o=>o.readings)),blood:Math.min(...outcomes.map(o=>o.blood))};
}

function followupScore(report,data,replay,extra,lag,balance=false){
 const {order}=replay.selection;
 const tickets=data.schedules.find(s=>s.name===order).tickets;
 const {bySurge}=catalogOrder(replay,tickets,lag);
 const starts=[],caseStarts=[];
 for(const [surge,batches] of bySurge){
   const weeks=batches.map((tickets,week)=>({week,tickets}));
   const queue=require("./allocation_continuation").continueScans(report,data,replay.plan,{weeks,surge,order},extra,lag,balance);
   const cases=queue.cases.map((visits,person)=>{
     const reports=visits.slice(0,-1).flatMap((row,i)=>row.map(t=>({
       metric:t.metric,visit:t.gestation,release:t.gestationalRelease,next:visits[i+1][0].gestation
     })));
     return {name:report.people[person].name,reports,timely:reports.filter(r=>r.release<r.next).length};
   });
   caseStarts.push({surge,cases});
   const eligible=cases.flatMap(c=>c.reports.map(r=>r.release<r.next));
   starts.push({surge,eligible:eligible.length,timely:eligible.filter(Boolean).length});
 }
 const shares=caseStarts.flatMap(s=>s.cases.filter(c=>c.reports.length).map(c=>({
   surge:s.surge,name:c.name,timely:c.timely,eligible:c.reports.length
 })));
 if(!shares.length)throw RangeError("No eligible follow-up reports");
 const floor=shares.reduce((a,b)=>a.timely*b.eligible<=b.timely*a.eligible?a:b);
 return {floor,balance,starts,caseStarts,minimum:Math.min(...starts.map(s=>s.timely)),eligible:starts[0].eligible};
}

const priorities={
 longitudinal:"minimize the worst pregnancy mean absolute error across weekly replays and 22 growth assumptions, then the overall mean, then spending",
 readings:"maximize minimum readings, then maximize timely follow-ups, then minimize cost",
 followup:"maximize timely follow-ups, then minimize cost, then maximize minimum readings",
 cost:"minimize cost, then maximize timely follow-ups, then maximize minimum readings",
 fair:"maximize the lowest individual timely share across surge starts after balancing follow-ups, then maximize timely reports, minimize cost and maximize minimum readings"
};
function compare(a,b,priority="readings"){
 const access=b.both-a.both||b.always.length-a.always.length;
 const readings=b.readings-a.readings, future=b.followup.minimum-a.followup.minimum, cost=a.plan.total-b.plan.total;
 const floor=priority==="fair"?b.followup.floor.timely*a.followup.floor.eligible-a.followup.floor.timely*b.followup.floor.eligible:0;
 const preference=priority==="fair"?floor||future||cost||readings:priority==="cost"?cost||future||readings:
   priority==="followup"?future||cost||readings:readings||future||cost;
 if(priority==="longitudinal")return access||a.longitudinal.maximum-b.longitudinal.maximum||
   a.longitudinal.average-b.longitudinal.average||cost||b.totalAccess-a.totalAccess;
 return access||preference||b.totalAccess-a.totalAccess;
}

// Upper bound with perfect timing information. Only the order can vary.
// Each bit represents one case. A subset can be guaranteed exactly when
// every timing has an eligible order covering that subset.
function informed(rows,names,fixed){
 if(names.length>8||new Set(names).size!==names.length)throw RangeError("Expected up to eight distinct cases");
 const mask=served=>served.reduce((bits,n)=>bits|(1<<names.indexOf(n)),0);
 const pairs=fixed.outcomes.map((base,i)=>rows.map(row=>{
   const o=row.outcomes[i];
   if(o.surge!==base.surge||o.pause!==base.pause)throw Error("Mismatched timing grid");
   return {...o,order:row.order,mask:mask(o.served)};
 }));
 const both=Math.min(...pairs.map(group=>Math.max(...group.map(o=>o.both))));
 const size=1<<names.length,minimum=new Float64Array(size).fill(Infinity);
 for(const group of pairs){
   const best=new Float64Array(size).fill(-1);
   for(const o of group)if(o.both>=both)best[o.mask]=Math.max(best[o.mask],o.readings);
   // Propagate the best reading count from every superset to its subsets.
   for(let bit=1;bit<size;bit*=2)for(let m=0;m<size;m++)if(!(m&bit))
     best[m]=Math.max(best[m],best[m|bit]);
   for(let m=0;m<size;m++)minimum[m]=Math.min(minimum[m],best[m]);
 }
 const members=m=>names.filter((_,i)=>m&(1<<i));
 let chosen=0;
 for(let m=1;m<size;m++){
   if(minimum[m]<0)continue;
   const delta=members(m).length-members(chosen).length;
   if(delta>0||delta===0&&(minimum[m]>minimum[chosen]||
      minimum[m]===minimum[chosen]&&m===mask(fixed.always)))chosen=m;
 }
 const readings=minimum[chosen];
 // Break remaining ties by total access across the unweighted grid on both sides.
 const guaranteed=members(chosen).length;
 let totalAccess=-1;
 for(let m=0;m<size;m++){
   if(minimum[m]!==readings||members(m).length!==guaranteed)continue;
   let total=0;
   for(const group of pairs){
     let high=-1;
     for(const o of group)if(o.readings>=readings&&(o.mask&m)===m)high=Math.max(high,o.both);
     if(high<both)throw Error("Infeasible common subset");
     total+=high;
   }
   if(total>totalAccess||total===totalAccess&&m===mask(fixed.always)){
     chosen=m;
     totalAccess=total;
   }
 }
 const outcomes=pairs.map((group,i)=>{
   const base=fixed.outcomes[i];
   const eligible=group.filter(o=>o.both>=both&&o.readings>=readings&&(o.mask&chosen)===chosen);
   const losses=o=>base.served.filter(n=>!o.served.includes(n));
   eligible.sort((a,b)=>b.both-a.both||losses(a).length-losses(b).length||
     Number(b.order===fixed.order)-Number(a.order===fixed.order));
   const {mask:unused,...o}=eligible[0];
   return {...o,lost:losses(o),gained:o.served.filter(n=>!base.served.includes(n))};
 });
 return {both,totalAccess,always:members(chosen),readings,outcomes,
   improved:outcomes.filter((o,i)=>o.both>fixed.outcomes[i].both).length,
   reduced:outcomes.filter((o,i)=>o.both<fixed.outcomes[i].both).length,
   displaced:outcomes.filter(o=>o.lost.length).length};
}

function advance(credits,labLag,scanLag,{extra=17,duration=2,priority="readings",shared=false}={},progress=()=>{}){
 if(typeof priority!=="string"||!Object.hasOwn(priorities,priority))throw RangeError("Unknown staffing priority");
 if(!Number.isInteger(credits)||credits<10||credits>30)throw RangeError("Advance planning needs 10 to 30 credits");
 if(!Number.isInteger(extra)||extra<0||extra>50||!Number.isInteger(duration)||duration<0||duration>4)
   throw RangeError("Invalid workload size or duration");
 const {report,data,paid,schedule}=setup();
 // The original tickets all precede follow-ups. Permuting their identities
 // cannot change future slots when the submission histogram is identical.
 const histogram=s=>s.tickets.map(t=>t.submitted).sort((a,b)=>a-b).join(",");
 if(new Set(data.schedules.map(histogram)).size!==1)throw Error("Different scan arrival schedules");
 const future=new Map();
 const screen=priority==="longitudinal"?require("./allocation_staffing").staffingScore(report,data,extra,scanLag):null;
 const plans=[],ranking=[],initialWinners=[];
 for(let scan=4;scan<=10;scan++)for(let laboratory=1;laboratory<=6;laboratory++)
   for(let backup=0;backup<=Math.min(laboratory,3);backup++)
     if(priceReservations({scan,laboratory,backup,credits:30}).total<=credits)
       plans.push({scan,laboratory,backup,credits});
 const replay=(plan,order)=>replayReservations(report,data,{...paid,extra,duration},{...schedule,labLag,scanLag,order},plan);
 for(const [index,plan] of plans.entries()){
   progress(index,plans.length);
   let best;
   const scores=[],rows=[],catalog=[];
   for(const {name,tickets} of data.schedules){
     const run=replay(plan,name);
     if(screen)catalog.push(catalogOrder(run,tickets,scanLag));
     if(!future.has(plan.scan)){
       future.set(plan.scan,followupScore(report,data,run,extra,scanLag));
       future.set(-plan.scan,followupScore(report,data,run,extra,scanLag,true));
     }
     const {starts,minimum,eligible,floor,balance}=future.get(priority==="fair"?-plan.scan:plan.scan);
     const row={...assess(run),followup:{starts,minimum,eligible,floor,balance}};
     rows.push(row);
     scores.push({order:name,totalAccess:row.totalAccess,both:row.both,always:row.always.length,readings:row.readings});
     if(!best||compare(row,best)<0)best=row;
   }
   initialWinners.push(best);
   if(screen){
     // The first two criteria outrank any forecast improvement. Every
     // order tied at those floors must be scored, including the old winner.
     const initial=best;
     const run=replay(plan,initial.order);
     for(const [i,row] of rows.entries()){
       if(row.both!==initial.both||row.always.length!==initial.always.length)continue;
       const policy=weekly(row,catalog,run,scanLag);
       const score=screen(plan,policy);
       row.longitudinal=score;
       scores[i].longitudinal=score;
       scores[i].weeklyBoth=policy.both;
       scores[i].weeklyAlways=policy.always.length;
     }
     for(const row of rows)if(row.longitudinal&&compare(row,best,priority)<0)best=row;
     best.orderSearch={initialOrder:initial.order,initialScore:initial.longitudinal,
       evaluated:scores.filter(s=>s.longitudinal).length,considered:scores.length};
   }
   ranking.push({...best,scores,informed:informed(rows,report.people.map(p=>p.name),best)});
 }
 // Within one staffing plan cost and future slots do not depend on order.
 // Compare policies before sorting so all use the same enumeration tie-break.
 const previous=screen?initialWinners.reduce((a,b)=>compare(b,a,priority)<0?b:a):null;
 const orderComparison=screen?{plan:previous.plan,order:previous.order,score:previous.longitudinal,
   evaluated:ranking.reduce((n,r)=>n+r.orderSearch.evaluated,0),considered:ranking.length*data.schedules.length}:undefined;
 const alternatives=Object.keys(priorities).filter(k=>screen||k!=="longitudinal").map(key=>{
   const candidates=(key==="longitudinal"?ranking:initialWinners).map(r=>({...r,followup:future.get(key==="fair"?-r.plan.scan:r.plan.scan)}));
   const win=candidates.reduce((a,b)=>compare(b,a,key)<0?b:a);
   return {priority:key,floor:win.followup.floor,caseStarts:win.followup.caseStarts,rule:priorities[key],plan:win.plan,order:win.order,both:win.both,
     always:win.always,readings:win.readings,timely:win.followup.minimum,eligible:win.followup.eligible};
 });
 ranking.sort((a,b)=>compare(a,b,priority));
 const top=ranking[0],chosen=replay(top.plan,top.order);
 const orders=data.schedules.map(s=>catalogOrder(replay(top.plan,s.name),s.tickets,scanLag));
 const observed=weekly(top,orders,chosen,scanLag);
 if(screen){
   const previousOrders=previous.plan.scan===top.plan.scan?orders:
     data.schedules.map(s=>catalogOrder(replay(previous.plan,s.name),s.tickets,scanLag));
   const priorPolicy=weekly(previous,previousOrders,replay(previous.plan,previous.order),scanLag);
   orderComparison.validation=require("./allocation_staffing").validateBatches(report,data,extra,scanLag,
     {plan:previous.plan,policy:priorPolicy},{plan:top.plan,policy:observed});
 }
 const queues=new Map(),paired=new Map();
 for(const outcome of observed.outcomes){
   const key=outcome.surge+","+outcome.order;
   if(!queues.has(key))queues.set(key,require("./allocation_continuation").continueScans(report,data,top.plan,outcome,extra,scanLag,priority==="fair"));
   if(!paired.has(key))paired.set(key,require("./allocation_continuation").continueScans(report,data,top.plan,outcome,extra,scanLag,priority!=="fair"));
   outcome.queueKey=key;
 }
 // Re-run the deterministic balancing rule with a common swap budget.
 // Prefixes preserve dependencies between swaps that share tickets.
 const full=priority==="fair"?queues:paired;
 const depth=Math.max(...Array.from(full.values(),q=>q.swaps.length));
 observed.prefixes=[];
 for(let cap=1;cap<depth;cap++){
   const partial={};
   for(const outcome of observed.outcomes){
     const key=outcome.queueKey;
     if(!partial[key])partial[key]=require("./allocation_continuation").continueScans(report,data,top.plan,outcome,extra,scanLag,true,cap);
   }
   observed.prefixes.push({cap,queues:partial});
 }
 const {directChoices,skippedChoices,sharesOf,compareShares}=require("./allocation_continuation");
 observed.subsets=skippedChoices(priority==="fair"?paired:queues,full,depth);
 observed.transfers=directChoices(priority==="fair"?paired:queues,full,[...observed.prefixes,...observed.subsets]);
 observed.sharedEnabled=shared;
 observed.shared=shared?require("./allocation_matching").sharedChoices(priority==="fair"?paired:queues,observed.transfers):[];
 observed.queues=Object.fromEntries(queues);
 observed.alternateQueues=Object.fromEntries(paired);
 const compareRolling=require("./allocation_forecasts").attachForecasts(report,observed,scanLag,paired);
 const candidates=[...observed.prefixes,...observed.subsets,...observed.transfers];
 for(const [i,c] of [...candidates,...observed.shared].entries()){
   c.sourceIndex=i;
   c.shares=observed.outcomes.flatMap(o=>sharesOf(c.queues[o.queueKey])).sort((a,b)=>a-b);
 }
 const evaluateCandidate=compareRolling([...candidates,...observed.shared]);
 require("./allocation_matching").retainShared(observed,candidates.length);
 candidates.push(...observed.shared);
 if(screen)require("./allocation_staffing").verifyWinner(observed,top.longitudinal);
 const matching=require("./allocation_matching").independentChoices(observed,candidates.length);
 observed.combinations=matching.choices;
 observed.matchingsEvaluated=matching.evaluated;
 candidates.push(...observed.combinations);
 observed.combinations.forEach(evaluateCandidate);
 observed.partialOrder=candidates.sort((a,b)=>compareShares(a.shares,b.shares)||a.audit.maximum-b.audit.maximum).map(c=>c.sourceIndex);
 const {surge,pause}=top.witness,scenario={surge,pause};
 const scan=chosen.scans.find(s=>s.surge===surge),lab=chosen.labs.find(l=>l.pause===pause);
 const baseline=chosen.cases.map(({name,due},i)=>({name,blood:lab.first[i]!==null&&lab.first[i]<=due,
   weeks:scan.releases[i].flat().map(w=>w!==null&&w<=due?w:null),
   metrics:forecast(report,chosen,scenario,[],i)}));
 const cases=baseline.map(c=>({...c,both:c.blood&&c.weeks.some(w=>w!==null),metrics:c.metrics.map(m=>({...m,change:0}))}));
 if(cases.filter(c=>c.both).length!==top.both)throw Error("Advance replay mismatch");
 return {selection:chosen.selection,plan:top.plan,scenario,workload:{extra,duration,surge,pause},baseline,
   results:[{both:top.both,worst:0,sum:0,moves:[],tested:1,cases}],
   budgetSearch:{advance:true,priority,orderComparison,alternatives,observed,allStarts:true,credits,ranking,orders:data.schedules.length,
     comparison:"Perfect timing information allows one order per start pair under identical staffing, access criteria and no exchanges. This is an upper bound, not a causal scheduling policy. Counts of improved, reduced and displaced timings compare against the fixed order.",
     rule:"Fix one queue order and staffing plan across every timing. Maximize minimum joint access, then count of cases always served, then "+priorities[priority]+". Timely follow-ups count reports released strictly before the next visit, taking the minimum across surge starts. Break ties by greater total joint access across the unweighted grid, then enumeration order."},
   scope:"Synthetic advance plan. Initial readings stay fixed. "+(priority==="fair"?"Same-week follow-up slots may be reassigned. ":"")+" Fixed-order interval widths in millimetres cover the displayed lowest-access timing. Weekly forecast paths use separate unadjusted model intervals for every timing. "+(screen?"Longitudinal ranking uses the weekly policy before redistribution.":"Forecasts do not influence ranking.")+" Baseline growth, 82 percent fit on block 11, coverage on blocks 12 and 13."};
}
module.exports={advance,assess,informed,compare,followupScore};
