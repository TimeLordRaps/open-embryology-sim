"use strict";

// Continue the same first-in, first-out queue. Previously submitted scan
// jobs retain priority even if they already missed the initial review.
function continueScans(report,data,plan,outcome,extra,lag,balance=false,maxSwaps=Infinity){
 const {step,hospital}=data.inputs;
 const {backlog,other,closed,partner}=hospital;
 if(partner||!Number.isInteger(plan.scan)||plan.scan<1||!Number.isInteger(lag)||lag<0)
   throw RangeError("Expected a single hospital with positive weekly capacity");
 const due=outcome.weeks.at(-1).week;
 const tickets=data.schedules.find(s=>s.name===outcome.order).tickets;
 const initial=report.people.map(()=>Array(6).fill(null));
 const pending=Array(backlog).fill(null),ledger=[],jobs=[];
 const cases=report.people.map((p,i)=>{
   const visits=[];
   for(let gestation=p.first+2*step;gestation<=40;gestation+=step){
     const submitted=p.start+gestation-p.first;
     if(submitted<=due)throw RangeError("Follow-up overlaps initial queue");
     const readings=Array.from({length:3},(_,metric)=>({person:i,metric,gestation,submitted}));
     visits.push(readings);
     jobs.push(...readings);
   }
   return visits;
 });
 // Within each submission week give each case one reading before its next.
 jobs.sort((a,b)=>a.submitted-b.submitted||a.metric-b.metric||a.person-b.person);
 // Only swap eligible readings submitted together. Preserve final visits,
 // background work and the position of every earlier submission.
 const last=jobs.at(-1).submitted;
 let completed=0;
 for(let week=0;week<=last||completed<jobs.length;week++){
   const opening=pending.length,background=other+(week===outcome.surge?extra:0);
   const existing=tickets.filter(t=>t.submitted===week);
   const arrivals=jobs.filter(t=>t.submitted===week);
   pending.push(...Array(background).fill(null),...existing);
   pending.push(...arrivals);
   const processed=pending.splice(0,week<closed?0:plan.scan);
   const earlier=[];
   for(const t of processed){
     if(!t)continue;
     if(t.gestation===undefined){
       const n=t.visit*3+t.m;
       if(initial[t.i][n]!==null)throw Error("Duplicate initial ticket");
       initial[t.i][n]=week+lag;
       earlier.push(t.i*6+n);
     }
     else{
       t.processed=week;
       t.release=week+lag;
       t.gestationalRelease=t.gestation+t.release-t.submitted;
       completed++;
     }
   }
   if(week<=due&&JSON.stringify(earlier)!==JSON.stringify(outcome.weeks[week].tickets))
     throw Error("Follow-up queue disagrees with weekly commitments");
   ledger.push({week,opening,background,existing:existing.length,arrivals:arrivals.length,
     processed:processed.length,closing:pending.length});
 }
 const swaps=[];
 if(balance){
   const eligible=cases.map(visits=>visits.slice(0,-1).flat());
   const early=t=>t.release<t.submitted+step;
   const counts=eligible.map(row=>row.filter(early).length);
   const shares=values=>values.flatMap((n,i)=>eligible[i].length?[n/eligible[i].length]:[]).sort((a,b)=>a-b);
   function better(a,b){
     const i=a.findIndex((v,i)=>v!==b[i]);
     return i>=0&&a[i]>b[i];
   }
   // Initial disruptions are over before follow-ups. Fixed capacity and
   // known submissions determine slots. Accept only strict improvements
   // to the sorted shares, comparing the lowest share first.
   while(swaps.length<maxSwaps){
     let best=shares(counts),choice;
     for(const [i,row] of eligible.entries())for(const [j,other] of eligible.entries()){
       if(i===j||!counts[i]||counts[j]===other.length)continue;
       const next=counts.slice();
       next[i]--;next[j]++;
       const candidate=shares(next);
       if(!better(candidate,best))continue;
       for(const a of row.slice().reverse()){
         if(!early(a))continue;
         const b=other.find(t=>a.submitted===t.submitted&&!early(t));
         if(!b)continue;
         best=candidate;
         choice={a,b,i,j};
         break;
       }
     }
     if(!choice)break;
     const {a,b,i,j}=choice;
     swaps.push({week:a.submitted,from:i,to:j,fromMetric:a.metric,toMetric:b.metric});
     [a.processed,b.processed]=[b.processed,a.processed];
     for(const t of [a,b]){
       t.release=t.processed+lag;
       t.gestationalRelease=t.gestation+t.release-t.submitted;
     }
     counts[i]--;counts[j]++;
   }
 }
 if(initial.some(row=>row.includes(null)))throw Error("Incomplete original scan queue");
 return {initial,balance,swaps,due,carry:ledger[due].closing,capacity:plan.scan,lag,ledger,cases};
}
function sharesOf(queue){
 return queue.cases.filter(v=>v.length>1).map(visits=>{
   const eligible=visits.slice(0,-1);
   const n=eligible.reduce((sum,row,i)=>sum+row.filter(t=>t.gestationalRelease<visits[i+1][0].gestation).length,0);
   return n/(3*eligible.length);
 }).sort((a,b)=>a-b);
}
function compareShares(a,b){
 const k=a.findIndex((x,i)=>x!==b[i]);
 return k<0?0:b[k]-a[k];
}
// Positions are one-based in the full swap log. A skipped operation can
// invalidate a later transfer. Require the exact original processing slots.
function subsetQueue(original,full,positions){
 const queue={...original,balance:true,swaps:[],cases:structuredClone(original.cases)};
 const skipped=new Set();
 for(const [i,swap] of full.swaps.entries()){
   const {week,from,to,fromMetric,toMetric}=swap;
   const keys=[from+","+week+","+fromMetric,to+","+week+","+toMetric];
   if(!positions.includes(i+1)){
     keys.forEach(k=>skipped.add(k));
     continue;
   }
   if(keys.some(k=>skipped.has(k)))return null;
   const ticket=(person,m)=>queue.cases[person].slice(0,-1).find(row=>row[m].submitted===week)[m];
   const a=ticket(from,fromMetric),b=ticket(to,toMetric);
   [a.processed,b.processed]=[b.processed,a.processed];
   for(const t of [a,b]){
     t.release=t.processed+queue.lag;
     t.gestationalRelease=t.gestation+t.release-t.submitted;
   }
   queue.swaps.push(swap);
 }
 if(queue.swaps.length&&compareShares(sharesOf(queue),sharesOf(original))>=0)return null;
 return queue;
}
function skippedChoices(original,full,depth){
 if(depth>10)throw RangeError("Swap search exceeds ten positions");
 const choices=[];
 for(let mask=2;mask<2**depth-1;mask++){
   if((mask&(mask+1))===0)continue;
   const positions=Array.from({length:depth},(_,i)=>i+1).filter(i=>mask&(1<<(i-1)));
   const queues={};
   let valid=true;
   for(const [key,q] of full){
     const result=subsetQueue(original.get(key),q,positions);
     if(!result){valid=false;break;}
     queues[key]=result;
   }
   if(valid)choices.push({positions,queues});
 }
 return choices;
}
// A fixed pair of tickets must work for every timing, including any
// surge that would move one ticket across its deadline.
function directChoices(original,full,existing){
 const entries=[...original];
 function tickets(q){
   return q.cases.flatMap(visits=>visits.slice(0,-1).flatMap((row,i)=>
     row.map(t=>({...t,early:t.gestationalRelease<visits[i+1][0].gestation}))));
 }
 const lists=entries.map(([,q])=>tickets(q));
 const encode=swaps=>JSON.stringify(swaps);
 const known=new Set([full,...existing.map(c=>new Map(Object.entries(c.queues)))].map(m=>
   encode(entries.map(([key])=>m.get(key).swaps))));
 const choices=[];
 for(const [i,a] of lists[0].entries()){
   if(!a.early)continue;
   for(const [j,b] of lists[0].entries()){
     if(b.early||a.person===b.person||a.submitted!==b.submitted)continue;
     if(!lists.every(row=>row[i].early&&!row[j].early))continue;
     const transfer={week:a.submitted,from:a.person,to:b.person,fromMetric:a.metric,toMetric:b.metric};
     if(known.has(encode(entries.map(()=>[transfer]))))continue;
     const queues={};
     let valid=true;
     for(const [key,q] of entries){
       const result=subsetQueue(q,{swaps:[transfer]},[1]);
       if(!result){valid=false;break;}
       queues[key]=result;
     }
     if(valid)choices.push({transfer,queues});
   }
 }
 return choices;
}
module.exports={directChoices,continueScans,sharesOf,compareShares,subsetQueue,skippedChoices};
