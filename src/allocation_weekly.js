"use strict";

// Only current processing opportunities, released blood results and prior
// commitments reach this decision function. Ticket numbers encode case and reading.
function chooseWeek(candidates,committed,blood){
 const seen=new Set(committed.map(t=>Math.floor(t/6)));
 let best;
 for(const tickets of candidates){
   const added=new Set(tickets.map(t=>Math.floor(t/6)).filter(i=>!seen.has(i)));
   const paired=[...added].filter(i=>blood[i]).length;
   if(!best||paired>best.paired||paired===best.paired&&added.size>best.distinct)
     best={tickets,paired,distinct:added.size};
 }
 return best.tickets;
}

function weekly(fixed,orders,replay,scanLag){
 const names=replay.cases.map(c=>c.name);
 const due=replay.cases[0].due;
 if(replay.cases.some(c=>c.due!==due))throw Error("Weekly policy requires a shared review deadline");
 const preferred=orders.find(o=>o.order===fixed.order);
 const catalog=[preferred,...orders.filter(o=>o!==preferred)];
 const outcomes=fixed.outcomes.map(base=>{
   const first=replay.labs.find(l=>l.pause===base.pause).first;
   let remaining=catalog;
   const committed=[],weeks=[];
   for(let week=0;week<=due;week++){
     const blood=first.map(w=>w!==null&&w<=week);
     const options=remaining.map(o=>o.bySurge.get(base.surge)[week]);
     const width=options[0].length;
     if(options.some(t=>t.length!==width))throw Error("Order changes available capacity");
     const tickets=chooseWeek(options,committed,blood);
     remaining=remaining.filter((_,i)=>tickets.every((t,j)=>options[i][j]===t));
     committed.push(...tickets);
     weeks.push({week,blood,tickets,remaining:remaining.length});
   }
   const visible=weeks.filter(w=>w.week+scanLag<=due).flatMap(w=>w.tickets);
   const served=names.filter((_,i)=>weeks.at(-1).blood[i]&&visible.some(t=>Math.floor(t/6)===i));
   return {surge:base.surge,pause:base.pause,order:remaining[0].order,weeks,served,both:served.length,
     readings:visible.length,lost:base.served.filter(n=>!served.includes(n)),gained:served.filter(n=>!base.served.includes(n))};
 });
 return {outcomes,both:Math.min(...outcomes.map(o=>o.both)),readings:Math.min(...outcomes.map(o=>o.readings)),
   always:names.filter(n=>outcomes.every(o=>o.served.includes(n))),
   totalAccess:outcomes.reduce((n,o)=>n+o.both,0),improved:outcomes.filter((o,i)=>o.both>fixed.outcomes[i].both).length,
   reduced:outcomes.filter((o,i)=>o.both<fixed.outcomes[i].both).length,displaced:outcomes.filter(o=>o.lost.length).length,
   scope:"Weekly choices maximize newly processed cases with released blood results, then all newly processed cases. Ties prefer the fixed order then catalog order. Earlier processing decisions cannot change. Ticket number is six times the zero-based case index plus the zero-based reading index. Weeks use the hospital clock."};
}

// The replay engine supplies the set of scan jobs processable this week for
// each candidate. Actual release dates and future arrivals stay outside chooseWeek.
function catalogOrder(replay,tickets,scanLag){
 const bySurge=new Map();
 for(const {surge,releases} of replay.scans){
   if(surge===null)continue;
   const weeks=Array.from({length:replay.cases[0].due+1},()=>[]);
   for(const {i,visit,m,submitted} of tickets){
     const release=releases[i][visit][m];
     if(release===null)continue;
     const week=release-scanLag;
     if(week<submitted)throw Error("Processing before submission");
     if(week<weeks.length)weeks[week].push(6*i+3*visit+m);
   }
   bySurge.set(surge,weeks);
 }
 return {order:replay.selection.order,bySurge};
}
module.exports={chooseWeek,weekly,catalogOrder};
