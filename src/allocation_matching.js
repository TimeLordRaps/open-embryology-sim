"use strict";
const {sharesOf,compareShares}=require("./allocation_continuation");
const {auditBalance}=require("./allocation_forecasts");

// Every available transfer moves exactly one timely reading. With fixed
// endpoints its effect on timely fractions is independent of the metric.
// An alternative is redundant only if another is at least as good for
// every error ceiling and the lowest-first access ordering.
function frontier(options){
 const kept=[];
 const dominates=(a,b)=>a.audit.maximum<=b.audit.maximum&&
   a.rollingAudit.maximum<=b.rollingAudit.maximum&&
   a.rollingStressAudit.maximum<=b.rollingStressAudit.maximum&&compareShares(a.shares,b.shares)<=0;
 for(const c of options){
   if(![c.audit,c.rollingAudit,c.rollingStressAudit].every(x=>Number.isFinite(x.maximum)))
     throw Error("Missing error bound");
   if(kept.some(k=>dominates(k,c)))continue;
   for(let i=kept.length-1;i>=0;i--)if(dominates(c,kept[i]))kept.splice(i,1);
   kept.push(c);
 }
 return kept;
}
function independentChoices(observed,offset){
 const best=new Map();
 for(const c of observed.transfers){
   const {from,to}=c.transfer,key=from+","+to;
   if(!best.has(key))best.set(key,[]);
   best.get(key).push(c);
 }
 const edges=[...best.values()].flatMap(frontier),options=[];
 const keys=Object.keys(observed.queues);
 const originals=observed.queues[keys[0]].balance?observed.alternateQueues:observed.queues;
 const counts=new Map();
 for(const o of observed.outcomes)counts.set(o.queueKey,(counts.get(o.queueKey)||0)+1);
 function visit(start,members,owners){
   if(members.length>1){
     const queues={},shares=[];
     for(const key of keys){
       const original=originals[key];
       const cases=original.cases.map((row,i)=>owners.has(i)?owners.get(i).queues[key].cases[i]:row);
       const q={...original,cases,balance:true,swaps:members.map(c=>c.transfer)};
       queues[key]=q;
       const values=sharesOf(q);
       for(let k=0;k<counts.get(key);k++)shares.push(...values);
     }
     shares.sort((a,b)=>a-b);
     const maximum=Math.max(...members.map(c=>c.audit.maximum));
     const worst=field=>({maximum:Math.max(...members.map(c=>c[field].maximum))});
     options.push({members,owners,queues,shares,maximum,audit:{maximum},
       rollingAudit:worst("rollingAudit"),rollingStressAudit:worst("rollingStressAudit")});
   }
   for(let i=start;i<edges.length;i++){
     const edge=edges[i],{from,to}=edge.transfer;
     if(owners.has(from)||owners.has(to))continue;
     visit(i+1,[...members,edge],new Map([...owners,[from,edge],[to,edge]]));
   }
 }
 visit(0,[],new Map());
 // Disjoint cases preserve the componentwise maximum for every audit.
 options.sort((a,b)=>a.maximum-b.maximum||compareShares(a.shares,b.shares));
 const choices=[];
 for(const option of frontier(options)){
   const {members,owners,queues,shares}=option;
   const sourceIndex=offset+choices.length;
   for(const outcome of observed.outcomes){
     for(const [i,pathIndex] of outcome.paths.entries()){
       const path=observed.paths[pathIndex],owner=owners.get(i);
       const source=owner?path.prefixSources[owner.sourceIndex]:observed.queues[outcome.queueKey].balance?"paired":"queued";
       if(path.prefixSources[sourceIndex]&&path.prefixSources[sourceIndex]!==source)throw Error("Conflicting combined replay");
       path.prefixSources[sourceIndex]=source;
     }
   }
   const audit=auditBalance(observed,sourceIndex);
   if(audit.maximum!==option.maximum)throw Error("Combined error disagrees with disjoint replays");
   choices.push({sourceIndex,queues,shares,audit,expected:[option.rollingAudit.maximum,option.rollingStressAudit.maximum],combined:members.map(c=>c.transfer)});
 }
 return {choices,evaluated:options.length};
}
// Each transfer has already been checked against the original queue at
// every timing. Distinct tickets can exchange slots simultaneously even
// when observations from both swaps condition the same later prediction.
function sharedChoices(original,transfers){
 const {subsetQueue}=require("./allocation_continuation");
 const groups=new Map();
 for(const [key,q] of original){
   // Equal follow-up slots can conceal different original report times.
   // Preserve each original schedule for longitudinal conditioning.
   const signature=JSON.stringify([q.initial,q.cases]);
   if(!groups.has(signature))groups.set(signature,{q,keys:[]});
   groups.get(signature).keys.push(key);
 }
 const choices=[];
 for(let i=0;i<transfers.length;i++)for(let j=i+1;j<transfers.length;j++){
   const swaps=[transfers[i].transfer,transfers[j].transfer];
   if(new Set(swaps.flatMap(t=>[t.from,t.to])).size===4)continue;
   const tickets=swaps.flatMap(t=>[t.from+","+t.week+","+t.fromMetric,t.to+","+t.week+","+t.toMetric]);
   if(new Set(tickets).size!==4)continue;
   const queues={};
   let valid=true;
   for(const {q,keys} of groups.values()){
     const result=subsetQueue(q,{swaps},[1,2]);
     if(!result){valid=false;break;}
     for(const key of keys)queues[key]=result;
   }
   if(valid)choices.push({queues,shared:swaps});
 }
 return choices;
}

// Preserve source labels for the retained schedules while discarding
// duplicate or dominated options from the exported comparison table.
function retainShared(observed,offset){
 const options=observed.shared;
 observed.sharedEvaluated=options.length;
 options.sort((a,b)=>a.audit.maximum-b.audit.maximum||compareShares(a.shares,b.shares));
 const kept=frontier(options);
 for(const path of observed.paths){
   if(!path.prefixSources)continue;
   const labels=kept.map(c=>path.prefixSources[c.sourceIndex]);
   path.prefixSources.splice(offset,options.length,...labels);
 }
 kept.forEach((c,i)=>c.sourceIndex=offset+i);
 observed.shared=kept;
}
module.exports={frontier,independentChoices,sharedChoices,retainShared};
