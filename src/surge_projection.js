"use strict";
const projectionTools=typeof module==="undefined"?{encounterSnapshot,scanReading,measurements,cases}:
 {...require("./encounter"),...require("./growth"),...require("./trajectory")};

const priorTools=typeof module==="undefined"?{scanTimeline,preserveReleaseGrid,scheduledVisit,maternalHistory}:
 {...require("./continuity"),...require("./maternal")};

// Shared queue times are absolute. Encounter replay starts at the chosen arrival.
function surgeProjection(input,out,choice,reader=projectionTools.scanReading){
 const {number,name,visit,metric,hour}=choice;
 const person=projectionTools.cases.find(p=>p.name===name);
 if(!person||!projectionTools.measurements.includes(metric)||!Number.isInteger(number)||
    number<1||number>input.cases.length)throw RangeError("Choose an existing encounter and scan.");
 if(!Number.isInteger(visit)||visit<0||visit>=person.visits.length||!Number.isInteger(hour)||hour<0||hour>168)
   throw RangeError("Invalid visit or review hour.");
 const plans=choice.priorPlans;
 if(plans!==undefined&&(!Array.isArray(plans)||plans.length!==visit))throw Error("Expected one plan per earlier visit.");
 const week=person.visits[visit][0],now=week*168+hour;
 const earlier=plans?priorTools.scanTimeline(person,visit-1,metric,now,plans,reader):null;
 const maternal=plans?priorTools.maternalHistory(person,visit-1,now,plans,priorTools.scheduledVisit):null;
 const arrival=input.cases[number-1].arrival;
 function project(plan){
   const entry=plan?.encounters.find(c=>c.caseNumber===number);
   const missing=out.unavailable.includes(number);
   if(missing===!!entry||entry&&entry.arrival!==arrival)throw Error("Inconsistent queue assignment.");
   const schedule=entry?{items:entry.items.map(job=>({...job,
     eligible:job.eligible-arrival,start:job.start-arrival,finish:job.finish-arrival}))}:null;
   const scan=schedule?.items.find(job=>job.name==="Ultrasound");
   if(entry&&!scan)throw Error("No ultrasound in assignment.");
   const snapshot=projectionTools.encounterSnapshot(person,visit,metric,hour,schedule,(name,w,m)=>
     earlier&&w!==week?earlier.find(r=>r.week===w).observed:reader(name,w,m));
   if(earlier){
     const last={week,release:scan?week*168+scan.finish:null,status:snapshot.scanStatus,observed:snapshot.history.at(-1).observed};
     priorTools.preserveReleaseGrid(snapshot,[...earlier,last],person,visit,metric,hour,schedule);
   }
   return {release:scan?.finish??null,site:scan?.site??null,snapshot};
 }
 return {choice,...(earlier?{earlier,maternal,absoluteHour:now}:{}),arrival,networkHour:arrival+hour,baseline:project(out.baseline),selected:project(out.selected)};
}
if(typeof module!=="undefined")module.exports={surgeProjection};

// Pair the same additional reporting hold across the two schedules. Partition
// at review and at changes to the set of earlier scans visible on release.
function reportDelayStudy(replay,maxHours,priorWeeks=0,shared=false,scanSpread=0,combine=false){
 if(typeof combine!=="boolean")throw RangeError("Choose a valid scan combination mode.");
 const review=typeof module==="undefined"?{preVisitEstimate,scoreVisit}:require("./velocity");
 const filter=typeof module==="undefined"?combineVisibleScans:require("./velocity").combineVisibleScans;
 if(!Number.isFinite(scanSpread)||scanSpread<0||scanSpread>10)
   throw RangeError("Choose a scan spread from 0 to 10 millimetres.");
 const generate=typeof module==="undefined"?scenarios:require("./velocity").scenarios;
 // This cache lives for one person, measurement and review week. Growth
 // depends on the effective starting estimate, spread and release-time grid.
 const cache=new Map(),samples=new WeakMap();
 function simulate(snap,spread,estimate=null){
   const anchor=estimate?{week:estimate.week,observed:estimate.mean}:snap.anchor;
   const id=JSON.stringify([anchor,snap.step,spread]);
   if(!cache.has(id)){
     const draws=new Map();
     const history=estimate?snap.history.map(r=>r.week===anchor.week?anchor:r):snap.history;
     const forecast=generate(metric,history,snap.step,person.seed,0,spread,
       (week,values)=>draws.set(week,values));
     cache.set(id,{forecast,draws});
   }
   return cache.get(id);
 }
 if(!Number.isInteger(priorWeeks)||priorWeeks<0||priorWeeks>16||typeof shared!=="boolean")
   throw RangeError("Choose a whole earlier hold from 0 to 16 weeks and a valid sharing mode.");
 if(!Number.isInteger(maxHours)||maxHours<0||maxHours>168)
   throw RangeError("Choose a whole reporting delay from 0 to 168 hours.");
 if(!replay.earlier)throw Error("Earlier visit plans required.");
 const {name,visit,metric,hour}=replay.choice;
 const person=projectionTools.cases.find(p=>p.name===name);
 // A nonnegative hold cannot uncover a previously hidden reading. Marginalize
 // irrelevant draws so missing and unassigned scans never multiply the groups.
 const eligible=replay.earlier.filter(r=>r.observed!==null&&priorWeeks>0).map(r=>r.week);
 const patterns=2**(shared&&eligible.length?1:eligible.length);
 function branch(plan,delay,earlier){
   const {week,history,services}=plan.snapshot;
   const finish=plan.release===null?null:plan.release+delay;
   const schedule=finish===null?null:{items:services.map(s=>s.name==="Ultrasound"?{...s,finish}:s)};
   const snap=projectionTools.encounterSnapshot(person,visit,metric,hour,schedule,
     (_,w)=>w===week?history.at(-1).observed:earlier.find(r=>r.week===w).observed);
   const last={week,release:finish===null?null:week*168+finish,status:snap.scanStatus,observed:snap.history.at(-1).observed};
   priorTools.preserveReleaseGrid(snap,[...earlier,last],person,visit,metric,hour,schedule);
   const fixed=simulate(snap,0),latest=scanSpread?simulate(snap,scanSpread):fixed;
   const trace=combine?filter(metric,snap.history,scanSpread):[];
   const estimate=trace.at(-1);
   const varied=estimate?simulate(snap,estimate.spread,estimate):latest;
   const result={status:snap.scanStatus,anchor:snap.anchor,forecast:varied.forecast};
   if(combine){
     result.trace=trace;
     const estimate=review.preVisitEstimate(metric,earlier,week,scanSpread);
     result.check=review.scoreVisit(estimate,last,replay.absoluteHour);
   }
   samples.set(result,{fixed,varied,latest});
   return result;
 }
 const groups=[];
 for(let pattern=0;pattern<patterns;pattern++){
   const held=eligible.filter((week,i)=>pattern&(1<<(shared?0:i)));
   const earlier=replay.earlier.map(r=>{
     if(!held.includes(r.week))return r;
     const release=r.release+168*priorWeeks;
     return release<=replay.absoluteHour?{...r,release}:{...r,release,status:"Pending",observed:null};
   });
   const cuts=new Set([0,maxHours+1]);
   for(const plan of [replay.baseline,replay.selected]){
     if(plan.release===null)continue;
     cuts.add(hour-plan.release+1);
     for(const r of earlier)if(r.observed!==null)
       cuts.add(r.release-plan.snapshot.week*168-plan.release+1);
   }
   const bounds=[...cuts].filter(n=>n>=0&&n<=maxHours+1).sort((a,b)=>a-b);
   for(const [i,from] of bounds.slice(0,-1).entries()){
     groups.push({from,to:bounds[i+1]-1,count:bounds[i+1]-from,
       ...(priorWeeks?{held,visible:earlier.filter(r=>r.observed!==null).map(r=>r.week)}:{}),
       baseline:branch(replay.baseline,from,earlier),selected:branch(replay.selected,from,earlier)});
   }
 }
 const total=(maxHours+1)*patterns;
 const weeks=[...new Set(groups.flatMap(g=>[...g.baseline.forecast,...g.selected.forecast].map(f=>f.week)))].sort((a,b)=>a-b);
 // Nearest ranks of the weighted empirical distribution. Repeated holds
 // contribute repeated samples without materializing every duplicate path.
 function pooled(key,week,field){
   const weights=new Map();
   for(const g of groups){
     const draws=samples.get(g[key])[field].draws.get(week);
     weights.set(draws,(weights.get(draws)??0)+g.count);
   }
   const values=[];
   for(const [draws,weight] of weights)
     for(const value of draws)values.push({value,weight});
   values.sort((a,b)=>a.value-b.value);
   const n=total*weights.keys().next().value.length;
   let rank=0,low=null;
   for(const {value,weight} of values){
     rank+=weight;
     if(low===null&&rank*10>=n)low=value;
     if(rank*10>=9*n)return {low,high:value};
   }
   throw Error("Incomplete forecast sample weights");
 }
 function summary(key){
   const available=groups.reduce((n,g)=>n+(g[key].status==="Available"?g.count:0),0);
   const forecasts=weeks.map(week=>{
     let count=0,sum=0;
     for(const g of groups){
       const row=g[key].forecast.find(f=>f.week===week);
       if(row){count+=g.count;sum+=row.center*g.count;}
     }
     const band=count===total?pooled(key,week,"varied"):null;
     const fixed=scanSpread&&band?pooled(key,week,"fixed"):band;
     const row={week,count,mean:count===total?sum/total:null,band,fixed};
     if(combine){
       row.latest=band?pooled(key,week,"latest"):null;
       row.latestMean=band?groups.reduce((n,g)=>n+g.count*samples.get(g[key]).latest.forecast.find(f=>f.week===week).center,0)/total:null;
     }
     return row;
   });
   const withoutAnchor=groups.reduce((n,g)=>n+(g[key].anchor===null?g.count:0),0);
   const result={available,forecasts,withoutAnchor};
   if(combine){
     const scored=groups.filter(g=>g[key].check.status==="Scored");
     const count=scored.reduce((n,g)=>n+g.count,0);
     const average=method=>count?scored.reduce((n,g)=>n+g.count*g[key].check[method].absolute,0)/count:null;
     result.check={count,combined:average("combined"),latest:average("latest")};
   }
   return result;
 }
 return {maxHours,priorWeeks,shared,scanSpread,combine,eligible,patterns,total,groups,baseline:summary("baseline"),selected:summary("selected")};
}
if(typeof module!=="undefined")module.exports.reportDelayStudy=reportDelayStudy;

// One outstanding update per arrived, assigned encounter without a released scan.
function forecastBacklog(out,replay,study){
 const now=replay.networkHour,number=replay.choice.number,n=study.maxHours+1;
 const rows=[];
 for(const route of ["baseline","selected"]){
   const arrivals=out[route].encounters.filter(c=>c.arrival<=now);
   const others=arrivals.filter(c=>c.caseNumber!==number).map(c=>c.items.find(j=>j.name==="Ultrasound").finish);
   const counts=Array.from({length:n},(_,d)=>others.filter(t=>t+d>now).length);
   // Convolve the independent release indicators once for all anchor groups.
   const probabilities=[1];
   for(const t of others){
     const p=Math.max(0,Math.min(1,(t+study.maxHours-now)/n));
     if(!p)continue;
     for(let k=probabilities.length;k>=0;k--)
       probabilities[k]=(probabilities[k]??0)*(1-p)+(probabilities[k-1]??0)*p;
   }
   const buckets=new Map();
   for(const g of study.groups){
     const {status,anchor}=g[route],week=anchor?.week??null;
     const key=JSON.stringify([status,week]);
     if(!buckets.has(key))buckets.set(key,{route,status,week,arrived:arrivals.length,histories:0,histogram:Array(arrivals.length+1).fill(0)});
     const b=buckets.get(key);
     const pending=Number(status==="Pending");
     b.histories+=g.count;
     for(let d=g.from;d<=g.to;d++)b.histogram[counts[d]+pending]++;
   }
   function summarize(weights,total){
     let mean=0,sum=0,p95=null;
     weights.forEach((w,k)=>{
       mean+=k*w;
       sum+=w;
       if(p95===null&&sum>=.95*total-1e-12)p95=k;
     });
     return {mean:mean/total,p95};
   }
   for(const b of buckets.values()){
     const pending=Number(b.status==="Pending");
     const separate=pending?[0,...probabilities]:probabilities;
     rows.push({...b,independent:summarize(separate,1),shared:summarize(b.histogram,b.histories)});
   }
 }
 return {networkHour:now,total:study.total,rows};
}
if(typeof module!=="undefined")module.exports.forecastBacklog=forecastBacklog;

// Replay the same earlier hold draw throughout one pregnancy. A released
// report with no measurement clears work but cannot anchor a forecast.
function scanWorkload(replay,study){
 const {hour}=replay.choice;
 const eligible=study.priorWeeks?replay.earlier.filter(r=>r.release!==null).map(r=>r.week):[];
 const patterns=2**(study.shared&&eligible.length?1:eligible.length);
 const total=patterns*(study.maxHours+1);
 const rows=[],peaks={};
 for(const route of ["baseline","selected"]){
   const plan=replay[route],week=plan.snapshot.week;
   const visits=[...replay.earlier.map(r=>r.week),week];
   const summaries=visits.map((week,i)=>({route,week,review:week*168+hour,
     pending:Array(i+2).fill(0),anchors:{},unassigned:0}));
   const peak=peaks[route]=Array(visits.length+1).fill(0);
   const timely=plan.release===null?0:Math.max(0,Math.min(study.maxHours+1,hour-plan.release+1));
   for(let mask=0;mask<patterns;mask++){
     const prior=replay.earlier.map(r=>{
       const i=eligible.indexOf(r.week);
       const held=i>=0&&(mask&(1<<(study.shared?0:i)));
       return {...r,release:held?r.release+168*study.priorWeeks:r.release};
     });
     let largest=0;
     function record(i,count,currentPending=false){
       const row=summaries[i];
       let pending=0,anchor="none",unassigned=0;
       for(const r of prior.slice(0,i+1)){
         if(r.release===null)unassigned++;
         else if(r.release>row.review)pending++;
         else if(r.observed!==null)anchor=r.week;
       }
       if(i===prior.length){
         if(plan.release===null)unassigned++;
         else if(currentPending)pending++;
         else if(plan.snapshot.history.at(-1).observed!==null)anchor=week;
         peak[Math.max(largest,pending)]+=count;
       }else largest=Math.max(largest,pending);
       row.pending[pending]+=count;
       row.anchors[anchor]=(row.anchors[anchor]??0)+count;
       row.unassigned=unassigned;
     }
     for(let i=0;i<prior.length;i++)record(i,study.maxHours+1);
     if(timely)record(prior.length,timely);
     if(total/patterns>timely)record(prior.length,study.maxHours+1-timely,true);
   }
   rows.push(...summaries);
 }
 return {hour,eligible,patterns,total,rows,peaks};
}
if(typeof module!=="undefined")module.exports.scanWorkload=scanWorkload;
