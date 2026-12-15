"use strict";
// Synthetic countermodel. No growth rates or transition tables from the estimator.
function logisticSize(column,week,person,normal){
 const [limit,rate,midpoint]=[[365,.138,21],[390,.128,24],[83,.135,24]][column];
 const scale=Math.exp(.025*normal(person+"/scale")+.015*normal(person+"/size/"+column));
 const shift=.75*normal(person+"/timing");
 return scale*limit/(1+Math.exp(-rate*(week-midpoint-shift)));
}
function historyDraws(seed){
 // Key draws by profile, pair, week and purpose so edits never shift other streams.
 function draw(key){
   let x=2166136261;
   for(const c of seed+"/"+key)x=Math.imul(x^c.charCodeAt(0),16777619);
   x=Math.imul(x^(x>>>16),0x7feb352d);
   x=Math.imul(x^(x>>>15),0x846ca68b);
   return (((x^(x>>>16))>>>0)+.5)/4294967296;
 }
 const normal=k=>Math.sqrt(-2*Math.log(draw(k+"/a")))*Math.cos(2*Math.PI*draw(k+"/b"));
 return {draw,normal};
}
function calendarHistories(calendar,metric,seed,spread,generator="increments",noise=spread,lateNoise=noise){
 if(!Number.isFinite(lateNoise)||lateNoise<0||lateNoise>10)throw RangeError("Invalid later reading noise");
 if(!["increments","logistic"].includes(generator)||!Number.isFinite(noise)||noise<0||noise>10)
   throw RangeError("Choose a history generator and reading error from zero to ten millimetres.");
 const tools=typeof module==="undefined"?{scanReading,measurements,advanceScan,preVisitEstimate,scoreVisit}:
   {...require("./growth"),...require("./velocity")};
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!tools.measurements.includes(metric)||
    !Number.isFinite(spread)||spread<0||spread>10)throw RangeError("Use a whole history seed from 0 to 4294967295 and a valid metric and scan spread.");
 const {draw,normal}=historyDraws(seed);
 const until=calendar.rows.at(-1).now;
 const people=new Map();
 for(const visit of calendar.visits){
   const id=visit.name+"/"+visit.pair;
   if(!people.has(id))people.set(id,[]);
   people.get(id).push(visit);
 }
 const histories=[];
 for(const [id,visits] of people){
   let prior=null;
   const records=[];
   for(const v of visits){
     const key=id+"/"+v.week;
     const base=tools.scanReading(v.name,v.week,metric);
     let value=null;
     if(calendar.weeks&&generator!=="logistic")throw RangeError("Alternate weeks require logistic histories");
     if(base!==null||calendar.weeks){
       const stream=metric===tools.measurements[0]?key:key+"/"+metric;
       let size;
       if(generator==="logistic"){
         size=logisticSize(tools.measurements.indexOf(metric),v.week,id,normal);
       }else{
         const next=tools.advanceScan(metric,prior,v.week);
         const mean=next.predicted??base;
         const deviation=next.variance===null?base*.03:Math.sqrt(next.variance);
         size=mean+deviation*normal(stream+"/growth");
         prior={week:v.week,mean:size,spread:0};
       }
       value=size+(v.week>=24?lateNoise:noise)*normal(stream+"/noise");
     }
     const hold=draw(calendar.shared?"common":key+"/hold")<.5?calendar.hold*168:0;
     const delay=Math.floor(draw(key+"/delay")*(calendar.maxHours+1));
     const release=v.release===null?null:v.release+hold+delay;
     const status=release===null?"Unassigned":release>until?"Pending":value===null?"Missing":"Available";
     const shift=(v.start-v.week)*168;
     const target={week:v.week,release:release===null?null:release-shift,status,observed:status==="Available"?value:null};
     const estimate=tools.preVisitEstimate(metric,records,v.week,spread);
     const check=tools.scoreVisit(estimate,target,until-shift);
     records.push({...target,check});
   }
   histories.push({id,records});
 }
 return {metric,seed,spread,generator,noise,...(lateNoise===noise?{}:{lateNoise}),until,histories};
}
if(typeof module!=="undefined")module.exports={calendarHistories};

function calendarFutures(data,step){
 const model=typeof module==="undefined"?{combineVisibleScans,scenarios}:require("./velocity");
 if(![4,5,6].includes(step))throw RangeError("Choose a four, five or six week projection interval.");
 const people=data.histories.map(({id,records})=>{
   const available=records.filter(r=>r.status==="Available"&&r.observed!==null&&Number.isInteger(r.release));
   const times=[...new Set(available.map(r=>r.release))].sort((a,b)=>a-b);
   const updates=times.map(issued=>{
     const inputs=available.filter(r=>r.release<=issued);
     const anchor=model.combineVisibleScans(data.metric,inputs,data.spread).at(-1);
     let seed=2166136261;
     for(const c of ["paths",data.seed,id,data.metric,anchor.week].join("/"))
       seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
     const samples=Array.from({length:12},()=>[]);
     const fits=new Uint8Array(2000).fill(1);
     let band;
     const points=model.scenarios(data.metric,[{week:anchor.week,observed:anchor.mean}],step,seed,0,anchor.spread,
       (week,sorted)=>{band=[sorted[199],sorted[1799]];},
       (week,values)=>{
         if(week*168<=issued)return;
         samples.forEach((s,i)=>s.push(values[i]));
         values.forEach((v,i)=>{if(v<band[0]||v>band[1])fits[i]=0;});
       }).filter(row=>row.week*168>issued);
     return {issued,inputs:inputs.map(r=>r.week),anchor:anchor.week,mean:anchor.mean,spread:anchor.spread,
       seed,points,samples:points.length?samples:[],inside:points.length?fits.reduce((a,b)=>a+b,0):null};
   });
   // Compare issued forecasts only at identical, still-future target weeks.
   updates.forEach((u,i)=>{
     const prior=updates[i-1];
     u.revision=prior?{
       previousIssue:prior.issued,
       readings:available.filter(r=>r.release===u.issued).map(({week,observed})=>({week,observed})),
       targets:u.points.flatMap(p=>{
         const old=prior.points.find(q=>q.week===p.week);
         return old?[{week:p.week,previous:old.center,current:p.center,change:p.center-old.center,
           previousWidth:old.high-old.low,currentWidth:p.high-p.low}]:[];
       })
     }:null;
   });
   return {id,updates};
 });
 return {step,count:2000,people};
}
if(typeof module!=="undefined")module.exports.calendarFutures=calendarFutures;

function jointCalendarIssue(series,id,issued,step,rho){
 const tools=typeof module==="undefined"?{measurements,combineVisibleScans,jointGrowth}:
   {...require("./growth"),...require("./velocity"),...require("./joint_growth")};
 if(!Number.isInteger(issued)||!Number.isFinite(rho)||rho<0||rho>1||series.length!==3)
   throw RangeError("Invalid joint projection settings");
 const inputs=[];
 const estimates=tools.measurements.map((metric,i)=>{
   const s=series[i];
   if(s.metric!==metric||s.seed!==series[0].seed||s.generator!==series[0].generator||s.noise!==series[0].noise||s.until!==series[0].until)throw RangeError("Mismatched histories");
   const records=s.histories.find(h=>h.id===id)?.records??[];
   const visible=records.filter(r=>r.status==="Available"&&Number.isInteger(r.release)&&r.release<=issued);
   inputs.push(visible.map(r=>({week:r.week,release:r.release,observed:r.observed})));
   return tools.combineVisibleScans(metric,visible,s.spread).at(-1);
 });
 if(estimates.some(x=>!x||x.week!==estimates[0].week)||!inputs.some(a=>a.some(r=>r.release===issued)))return null;
 const anchor={week:estimates[0].week,sizes:estimates.map(x=>x.mean)};
 let seed=2166136261;
 for(const c of ["paths",series[0].seed,id,tools.measurements[0],anchor.week].join("/"))
   seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
 // Equal pairwise correlations require this residual correlation after conditioning on head.
 const trial=tools.jointGrowth({anchor,now:Math.floor(issued/168),seed,step,persistence:0,
   spread:estimates.map(x=>x.spread),headAbdomen:rho,headFemur:rho,residual:rho/(1+rho)});
 if(!trial)return null;
 const {paths,...summary}=trial;
 return {id,issued,rho,pathsPerIssue:paths.length,visible:inputs,...summary,samples:paths.slice(0,12)};
}
if(typeof module!=="undefined")module.exports.jointCalendarIssue=jointCalendarIssue;

// Use one common calendar cutoff. Only the latest issued projection per person
// contributes, and its already elapsed grid points are excluded.
function calendarPopulation(calendar,series,now,step,rho){
 return populationSnapshot(calendar,series,now,step,rho,jointCalendarIssue);
}
function populationSnapshot(calendar,series,now,step,rho,project){
 if(!calendar.rows.some(r=>r.now===now)||![4,5,6].includes(step)||!Number.isFinite(rho)||rho<0||rho>1||
    series.length!==3||series.some(s=>s.until!==calendar.rows.at(-1).now))
   throw RangeError("Invalid population review settings");
 const people=[],groups=new Map(),offsets=new Map();
 for(const v of calendar.visits){
   const id=v.name+"/"+v.pair,offset=v.start-v.week;
   if(!offsets.has(id))offsets.set(id,{offset,first:v.start*168});
   const info=offsets.get(id);
   if(info.offset!==offset)throw RangeError("Inconsistent pregnancy clock");
   info.first=Math.min(info.first,v.start*168);
 }
 for(const s of series){
   const ids=new Set(s.histories.map(h=>h.id));
   if(ids.size!==s.histories.length||ids.size!==offsets.size||[...ids].some(id=>!offsets.has(id)))
     throw RangeError("Mismatched population");
 }
 for(const [id,{offset,first}] of offsets){
   const base={id,offset};
   if(first>now){people.push({...base,status:"Before first visit"});continue;}
   const cutoff=now-offset*168;
   const releases=series.flatMap(s=>s.histories.find(h=>h.id===id).records
     .filter(r=>r.status==="Available"&&Number.isInteger(r.release)&&r.release<=cutoff).map(r=>r.release));
   if(!releases.length){people.push({...base,status:"No visible measurement"});continue;}
   const issued=Math.max(...releases);
   const result=project(series,id,issued,step,rho);
   if(!result){people.push({...base,issued,status:"No supported joint projection"});continue;}
   const points=[];
   for(const [j,r] of result.linked.entries()){
     const week=r.week+offset;
     if(week*168<=now)continue;
     const independent=result.independent[j].inside,linked=r.inside;
     points.push({week,pregnancyWeek:r.week,independent,linked,centers:r.stats.map(s=>s.center)});
     if(!groups.has(week))groups.set(week,{week,people:0,paths:0,independent:0,linked:0});
     const g=groups.get(week);
     g.people++;g.paths+=result.pathsPerIssue;g.independent+=independent;g.linked+=linked;
   }
   people.push({...base,issued,status:points.length?"Projected":"Grid elapsed",inputs:result.inputs,points});
 }
 return {now,step,rho,people,groups:[...groups.values()].sort((a,b)=>a.week-b.week)};
}
if(typeof module!=="undefined")module.exports.calendarPopulation=calendarPopulation;

// Compare only targets that remain in the future at the second review.
function populationRevisions(calendar,series,now,step,rho){
 if(!calendar.rows.some(r=>r.now===now))throw RangeError("Unknown review hour");
 const cache=new Map(),reviews=[];
 function project(data,id,issued){
   const key=JSON.stringify([id,issued]);
   if(!cache.has(key))cache.set(key,jointCalendarIssue(data,id,issued,step,rho));
   return cache.get(key);
 }
 let prior=null;
 for(const row of calendar.rows){
   if(row.now>now)break;
   const current=populationSnapshot(calendar,series,row.now,step,rho,project);
   if(prior){
     const changes=[],absolute=[0,0,0];
     let added=0,removed=0,elapsed=0,retained=0;
     for(const person of current.people){
       const old=prior.people.find(p=>p.id===person.id);
       const previous=old.points??[],next=person.points??[];
       for(const point of previous){
         if(point.week*168<=current.now)elapsed++;
         else if(!next.some(p=>p.week===point.week))removed++;
       }
       for(const point of next){
         const before=previous.find(p=>p.week===point.week);
         if(!before){added++;continue;}
         if(old.issued===person.issued){retained++;continue;}
         const delta=point.centers.map((v,i)=>v-before.centers[i]);
         delta.forEach((v,i)=>absolute[i]+=Math.abs(v));
         changes.push({id:person.id,week:point.week,from:old.issued,to:person.issued,delta,before:before.centers,after:point.centers});
       }
     }
     reviews.push({week:row.week,from:prior.now,to:current.now,added,removed,elapsed,retained,changes,
       meanAbsolute:changes.length?absolute.map(x=>x/changes.length):null});
   }
   prior=current;
 }
 return {now,step,rho,reviews,scores:scoreRevisions(calendar,series,now,reviews)};
}
if(typeof module!=="undefined")module.exports.populationRevisions=populationRevisions;

// Freeze both predictions before consulting the target reading. Local release
// hours use the individual's pregnancy clock, not the first Aster calendar.
function scoreRevisions(calendar,series,now,reviews){
 const estimate=typeof module==="undefined"?preVisitEstimate:require("./velocity").preVisitEstimate;
 const offsets=new Map(calendar.visits.map(v=>[v.name+"/"+v.pair,v.start-v.week]));
 const changes=reviews.flatMap(r=>r.changes);
 function summarize(rows){
   const n=rows.length;
   const mean=k=>n?rows.reduce((s,r)=>s+r[k],0)/n:null;
   const better=rows.filter(r=>r.afterError<r.beforeError).length;
   const worse=rows.filter(r=>r.afterError>r.beforeError).length;
   return {n,before:mean("beforeError"),after:mean("afterError"),better,worse,tied:n-better-worse,rows};
 }
 return series.map((s,i)=>{
   const grid=[],scheduled=[];
   let noVisit=0,unreleased=0;
   for(const h of s.histories){
     const offset=offsets.get(h.id),cutoff=now-168*offset;
     const visible=r=>r.status==="Available"&&Number.isInteger(r.release)&&r.release<=cutoff&&Number.isFinite(r.observed);
     function score(target,from,to,before,after){
       if(!(from<to&&to<target.week*168&&target.release>=target.week*168))throw RangeError("Invalid forecast chronology");
       return {id:h.id,week:target.week,from,to,release:target.release,observed:target.observed,before,after,
         beforeError:Math.abs(before-target.observed),afterError:Math.abs(after-target.observed)};
     }
     for(const x of changes.filter(x=>x.id===h.id)){
       const target=h.records.find(r=>r.week+offset===x.week);
       if(!target){noVisit++;continue;}
       if(!visible(target)){unreleased++;continue;}
       grid.push(score(target,x.from,x.to,x.before[i],x.after[i]));
     }
     // Independent of display spacing. Reconstruct each supported prediction
     // for a scheduled target from reports visible at that issue hour.
     for(const target of h.records){
       if(!visible(target))continue;
       const prior=h.records.filter(r=>r.week<target.week&&visible(r)&&r.release<target.week*168);
       const forecasts=[];
       for(const t of [...new Set(prior.map(r=>r.release))].sort((a,b)=>a-b)){
         const e=estimate(s.metric,prior.filter(r=>r.release<=t),target.week,s.spread);
         if(e)forecasts.push({t,mean:e.combined.mean,inputs:e.inputs});
       }
       if(forecasts.length<2)continue;
       const a=forecasts[0],b=forecasts.at(-1);
       scheduled.push({...score(target,a.t,b.t,a.mean,b.mean),forecasts});
     }
   }
   return {metric:s.metric,grid:{...summarize(grid),noVisit,unreleased},scheduled:summarize(scheduled)};
 });
}
if(typeof module!=="undefined")module.exports.scoreRevisions=scoreRevisions;

// Alternative visits use the same latent logistic curves at all shared weeks.
function compareCalendarSchedules(c,seed,spread,noise){
 const tools=typeof module==="undefined"?{scanCalendar,measurements}:
   {...require("./scan_calendar"),...require("./growth")};
 const schedules=[[16,20,24,32],[16,21,26,32],[16,22,28,32]].map(weeks=>{
   const calendar=tools.scanCalendar(c.plans,c.offset,c.hour,c.maxHours,c.hold,c.shared,c.lanes,c.pairsCount,c.reservations,weeks);
   const series=tools.measurements.map(m=>calendarHistories(calendar,m,seed,spread,"logistic",noise));
   const scores=scoreRevisions(calendar,series,calendar.rows.at(-1).now,[]);
   return {weeks,until:calendar.rows.at(-1).now,wait:calendar.visits.reduce((n,v)=>n+v.wait,0),
     metrics:scores.map(s=>({metric:s.metric,rows:s.scheduled.rows.filter(r=>r.week===32)}))};
 });
 const matched=tools.measurements.map((metric,i)=>{
   const maps=schedules.map(s=>new Map(s.metrics[i].rows.map(r=>[r.id,r])));
   const ids=[...maps[0].keys()].filter(id=>maps.every(m=>m.has(id)));
   for(const id of ids)if(!maps.every(m=>m.get(id).observed===maps[0].get(id).observed))
     throw Error("Inconsistent synthetic target");
   const summaries=maps.map(m=>{
     const mean=k=>ids.length?ids.reduce((sum,id)=>sum+m.get(id)[k],0)/ids.length:null;
     return {eligible:m.size,earlier:mean("beforeError"),later:mean("afterError")};
   });
   return {metric,ids,summaries};
 });
 return {seed,spread,noise,generator:"logistic",people:2*c.pairsCount,schedules,matched};
}
if(typeof module!=="undefined")module.exports.compareCalendarSchedules=compareCalendarSchedules;


// Retrospective simulator-only comparison. Never supply these targets to the forecast.
function scoreLogisticRevisions(data,futures){
 if(data.generator!=="logistic")return null;
 const column=(typeof module==="undefined"?measurements:require("./growth").measurements).indexOf(data.metric);
 if(column<0)throw RangeError("Unknown growth measurement");
 const {normal}=historyDraws(data.seed);
 const rows=[];
 for(const {id,updates} of futures.people)for(const u of updates){
   for(const t of u.revision?.targets??[]){
     if(t.week*168<=u.issued)throw RangeError("Elapsed revision target");
     const size=logisticSize(column,t.week,id,normal);
     const before=Math.abs(t.previous-size),after=Math.abs(t.current-size);
     rows.push({id,issued:u.issued,week:t.week,size,before,after,narrower:t.currentWidth<t.previousWidth});
   }
 }
 const narrower=rows.filter(r=>r.narrower);
 return {metric:data.metric,seed:data.seed,rows,narrower:narrower.length,
   closer:narrower.filter(r=>r.after<r.before).length,
   farther:narrower.filter(r=>r.after>r.before).length};
}
if(typeof module!=="undefined")module.exports.scoreLogisticRevisions=scoreLogisticRevisions;

// Score every issued future point, including forecasts with no earlier revision.
function logisticCoverage(data,step){
 if(data.generator!=="logistic")return null;
 const column=(typeof module==="undefined"?measurements:require("./growth").measurements).indexOf(data.metric);
 if(column<0)throw RangeError("Unknown growth measurement");
 const {normal}=historyDraws(data.seed);
 const targets=[],rows=[];
 const spreads=[...new Set([0,2,5,10,data.spread,data.noise])].sort((a,b)=>a-b);
 for(const [index,spread] of spreads.entries()){
   const forecasts=calendarFutures({...data,spread},step);
   const bounds=[];
   for(const {id,updates} of forecasts.people)for(const {issued,points} of updates)for(const p of points){
     const hours=p.week*168-issued;
     if(hours<=0||!Number.isFinite(p.high-p.low)||p.high<p.low)throw RangeError("Invalid coverage interval");
     if(!index)targets.push({id,issued,week:p.week,hours,size:logisticSize(column,p.week,id,normal)});
     const t=targets[bounds.length];
     if(!t||t.id!==id||t.issued!==issued||t.week!==p.week)throw Error("Unmatched coverage targets");
     bounds.push([p.low,p.high]);
   }
   if(bounds.length!==targets.length)throw Error("Missing coverage targets");
   for(const horizon of ["all","through eight weeks","beyond eight weeks"]){
     let below=0,inside=0,above=0,width=0;
     for(const [i,t] of targets.entries()){
       if(horizon!=="all"&&(t.hours<=8*168)!==(horizon==="through eight weeks"))continue;
       const [low,high]=bounds[i];
       width+=high-low;
       if(t.size<low)below++;
       else if(t.size>high)above++;
       else inside++;
     }
     const count=below+inside+above;
     rows.push({spread,horizon,count,below,inside,above,meanWidth:count?width/count:null});
   }
 }
 return {metric:data.metric,seed:data.seed,noise:data.noise,assumed:data.spread,step,targets,rows};
}
if(typeof module!=="undefined")module.exports.logisticCoverage=logisticCoverage;

// Synthetic retrospective experiment only. The displayed forecasts stay unchanged.
function reportSurprise(records,issued){
 let peak=null;
 for(const r of records){
   if(r.release!==issued||r.status!=="Available"||r.check.status!=="Scored")continue;
   const sd=r.check.estimate.combined.deviation;
   const value=Math.abs(r.check.combined.error)/sd;
   if(sd>0&&Number.isFinite(value))peak=Math.max(peak??0,value);
 }
 return peak;
}
function accumulatedSurprise(records,issued){
 const times=[...new Set(records.map(r=>r.release).filter(t=>Number.isInteger(t)&&t<=issued))].sort((a,b)=>a-b);
 const values=times.map(t=>reportSurprise(records,t)).filter(v=>v!==null);
 const count=values.length;
 const accumulated=reportSurprise(records,issued)===null?null:Math.hypot(...values)/Math.sqrt(count);
 return {count,accumulated};
}
function compareWarnings(reports){
 const available=reports.filter(r=>r.flagged!==null&&r.historyFlag!==null&&r.missed!==null);
 function counts(missed){
   const group=available.filter(r=>r.missed===missed);
   return {total:group.length,both:group.filter(r=>r.flagged&&r.historyFlag).length,
     gained:group.filter(r=>!r.flagged&&r.historyFlag).length,lost:group.filter(r=>r.flagged&&!r.historyFlag).length,
     neither:group.filter(r=>!r.flagged&&!r.historyFlag).length};
 }
 return {excluded:reports.length-available.length,misses:counts(true),noMiss:counts(false)};
}
function sharedWarningCutoff(reports,cutoff,percent){
 if(![0,25,50,75,100].includes(percent)||!(cutoff===null||Number.isFinite(cutoff)&&cutoff>=0))
   throw RangeError("Invalid warning comparison");
 const rows=reports.map(r=>{
   const {surprise,accumulated}=r;
   if(cutoff===null||!Number.isFinite(surprise)||!Number.isFinite(accumulated))
     return {...r,flagged:null,historyFlag:null};
   const score=percent===100?accumulated:surprise+(accumulated-surprise)*(percent/100);
   return {...r,flagged:surprise>cutoff,historyFlag:score>cutoff};
 });
 return {cutoff,percent,paired:compareWarnings(rows),repeated:compareWarnings(rows.filter(r=>r.count>=2))};
}
if(typeof module!=="undefined")Object.assign(module.exports,{reportSurprise,accumulatedSurprise,compareWarnings,sharedWarningCutoff});

// All records for a report must refer to the same pregnancy and scan weeks.
function scanContrast(series,id,issued){
 if(series.length!==3||!Number.isInteger(issued))return null;
 const blocks=series.map(map=>(map.get(id)??[]).filter(r=>r.release===issued&&r.status==="Available"));
 if(!blocks[0].length||blocks.some(b=>b.length!==blocks[0].length||new Set(b.map(r=>r.week)).size!==b.length))return null;
 let peak=null;
 for(const {week} of blocks[0]){
   const readings=blocks.map(b=>b.find(r=>r.week===week));
   if(readings.some(r=>r?.check?.status!=="Scored"||!(r.check.estimate.combined.deviation>0)))return null;
   const z=readings.map(r=>r.check.combined.error/r.check.estimate.combined.deviation);
   if(!z.every(Number.isFinite))return null;
   peak=Math.max(peak??0,Math.abs(z[0]-(z[1]+z[2])/2));
 }
 return peak;
}
if(typeof module!=="undefined")module.exports.scanContrast=scanContrast;

function calibrateGrowthBands(calendar,metric,spread,noise,step,fit=[12000,12001,12002],test=[13000,13001,13002],repeat=[]){
 const metrics=typeof module==="undefined"?measurements:require("./growth").measurements;
 const column=metrics.indexOf(metric);
 if(column<0||!fit.length||!test.length||new Set([...fit,...test,...repeat]).size!==fit.length+test.length+repeat.length)
   throw RangeError("Use distinct fitting and evaluation seeds and a known measurement");
 function sample(seed,lateNoise=noise){
   const data=calendarHistories(calendar,metric,seed,spread,"logistic",noise,lateNoise);
   const {normal}=historyDraws(seed);
   const records=new Map(data.histories.map(h=>[h.id,h.records]));
   const series=[records,...metrics.filter(m=>m!==metric).map(m=>{
     const other=calendarHistories(calendar,m,seed,spread,"logistic",noise,lateNoise);
     return new Map(other.histories.map(h=>[h.id,h.records]));
   })];
   const points=[];
   for(const {id,updates} of calendarFutures(data,step).people)for(const u of updates)for(const p of u.points){
     const hours=p.week*168-u.issued;
     const radius=(p.high-p.low)/2;
     const distance=Math.abs(logisticSize(column,p.week,id,normal)-(p.low+p.high)/2);
     if(hours<=0||!(radius>0)||!Number.isFinite(distance/radius))throw RangeError("Invalid band target");
     points.push({seed,contrast:scanContrast(series,id,u.issued),...accumulatedSurprise(records.get(id),u.issued),surprise:reportSurprise(records.get(id),u.issued),id,issued:u.issued,week:p.week,exposed:u.inputs.some(w=>w>=24),near:hours<=8*168,radius,distance});
   }
   return points;
 }
 const training=fit.flatMap(seed=>sample(seed));
 function issues(points){
   const groups=new Map();
   for(const p of points){
     const key=JSON.stringify([p.seed,p.id,p.issued]);
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(p);
   }
   return [...groups.values()];
 }
 const eligible=issues(training.filter(p=>p.exposed)).map(group=>group[0]).filter(p=>p.surprise!==null);
 const matched=eligible.filter(p=>p.contrast!==null);
 function cutoff(field){
   const values=matched.map(p=>p[field]).sort((a,b)=>a-b);
   return values.length<20?null:values[Math.ceil(.9*values.length)-1];
 }
 const scanRule={training:matched.length,current:cutoff("surprise"),contrast:cutoff("contrast")};
 const accumulatedScores=eligible.map(p=>p.accumulated).sort((a,b)=>a-b);
 const historyThreshold=eligible.length>=20?accumulatedScores[Math.ceil(.9*eligible.length)-1]:null;
 const scores=eligible.map(p=>p.surprise)
   .filter(x=>x!==null).sort((a,b)=>a-b);
 const threshold=scores.length>=20?scores[Math.ceil(.9*scores.length)-1]:null;
 const bands=[true,false].map(near=>{
   const ratios=training.filter(p=>p.near===near).map(p=>p.distance/p.radius).sort((a,b)=>a-b);
   const rank=Math.ceil(.8*ratios.length);
   return {near,training:ratios.length,rank,scale:rank?ratios[rank-1]:null};
 });
 function summarize(points,scale){
   if(!points.length||scale===null)return null;
   let inside=0,width=0,score=0;
   for(const p of points){
     const radius=p.radius*scale;
     if(p.distance<=radius)inside++;
     width+=2*radius;
     score+=2*radius+10*Math.max(0,p.distance-radius);
   }
   return {inside,meanWidth:width/points.length,meanScore:score/points.length};
 }
 function evaluate(seeds){
   const evaluated=bands.map(b=>({...b}));
   const samples=seeds.map(seed=>({seed,points:sample(seed)}));
   const trials=[...new Set([0,noise,10])].sort((a,b)=>a-b).map(lateNoise=>{
     const points=samples.flatMap(({seed,points:reference})=>{
       const current=lateNoise===noise?reference:sample(seed,lateNoise);
       if(current.length!==reference.length)throw Error("Changed forecast count");
       return current.filter((p,i)=>{
         const q=reference[i];
         if(["id","issued","week","exposed"].some(k=>p[k]!==q[k]))throw Error("Changed forecast schedule");
         if(!p.exposed&&(p.radius!==q.radius||p.distance!==q.distance))throw Error("Later reading influenced earlier forecast");
         return p.exposed;
       });
     });
     return {lateNoise,points};
   });
   for(const band of evaluated){
     function compare(points){
       const group=points.filter(p=>p.near===band.near);
       return {count:group.length,original:summarize(group,1),adjusted:summarize(group,band.scale)};
     }
     band.afterRelease=trials.map(({lateNoise,points})=>{
       const reports=issues(points.filter(p=>p.near===band.near)).map(group=>{
         const {seed,id,issued,surprise,count,accumulated,contrast}=group[0];
         const historyFlag=historyThreshold===null||accumulated===null?null:accumulated>historyThreshold;
         const flagged=threshold===null||surprise===null?null:surprise>threshold;
         const missed=band.scale===null?null:group.some(p=>p.distance>p.radius*band.scale);
         return {seed,id,issued,surprise,count,accumulated,contrast,historyFlag,flagged,missed,targets:group.length};
       });
       const shared=[threshold,historyThreshold].map(cutoff=>
         [0,25,50,75,100].map(percent=>sharedWarningCutoff(reports,cutoff,percent)));
       const crossScan=compareWarnings(reports.map(r=>({
         missed:r.missed,
         flagged:r.surprise===null||scanRule.current===null?null:r.surprise>scanRule.current,
         historyFlag:r.contrast===null||scanRule.contrast===null?null:r.contrast>scanRule.contrast
       })));
       return {lateNoise,...compare(points),reports,crossScan,shared,paired:compareWarnings(reports),repeated:compareWarnings(reports.filter(r=>r.count>=2))};
     });
     band.evaluation=compare(samples.flatMap(s=>s.points));
     band.bySeed=samples.map(s=>({seed:s.seed,...compare(s.points)}));
   }
   return evaluated;
 }
 const primary=evaluate(test);
 const replication=repeat.length?{seeds:repeat,bands:evaluate(repeat)}:null;
 return {metric,spread,noise,step,fit,test,bands:primary,replication,scanRule,warning:{training:scores.length,threshold,historyThreshold}};
}
if(typeof module!=="undefined")module.exports.calibrateGrowthBands=calibrateGrowthBands;
