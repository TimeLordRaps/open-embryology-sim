"use strict";
// Fit a separate constant for each measurement and visit schedule.
// The median minimizes the training sum of absolute errors.
function calendarOffsets(errors){
 return errors.map(values=>{
   if(!values.length)return null;
   if(!values.every(Number.isFinite))throw RangeError("Nonfinite training error");
   const a=values.slice().sort((x,y)=>x-y);
   return -(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
 });
}
function calendarBiasStudy(c,spread,noise){
 const model=typeof module==="undefined"?{compareCalendarSchedules,calendarHistories,scoreRevisions,measurements}:
   {...require("./calendar_histories"),...require("./growth")};
 const training=Array.from({length:50},(_,i)=>i),testing=training.map(i=>i+1000);
 function batches(seed){
   const result=model.compareCalendarSchedules(c,seed,spread,noise);
   return result.matched.flatMap((m,i)=>{
     const ids=new Set(m.ids);
     return result.schedules.map(s=>({metric:m.metric,weeks:s.weeks,rows:s.metrics[i].rows.filter(r=>ids.has(r.id))}));
   });
 }
 const train=Array.from({length:9},()=>[]);
 for(const seed of training)batches(seed).forEach((b,i)=>{
   for(const r of b.rows)train[i].push(r.after-r.observed);
 });
 const offsets=calendarOffsets(train);
 function summarize(rows,offset){
   const n=rows.length;
   const mean=f=>n?rows.reduce((a,r)=>a+f(r),0)/n:null;
   return {n,first:mean(r=>Math.abs(r.before-r.observed)),bias:mean(r=>r.after-r.observed),
     last:mean(r=>Math.abs(r.after-r.observed)),
     adjusted:offset===null?null:mean(r=>Math.abs(r.after+offset-r.observed))};
 }
 const results=[];
 for(const seed of testing){
   const control=model.measurements.map(metric=>{
     const data=model.calendarHistories(c,metric,seed,spread,"increments",noise);
     return model.scoreRevisions(c,[data],data.until,[])[0].scheduled.rows.filter(r=>r.week===32);
   });
   batches(seed).forEach((b,i)=>{
     const group=results[i]??={metric:b.metric,weeks:b.weeks,trainingCount:train[i].length,offset:offsets[i],runs:[]};
     group.runs.push({seed,test:summarize(b.rows,group.offset),transfer:summarize(control[Math.floor(i/3)],group.offset)});
   });
 }
 for(const group of results)for(const key of ["test","transfer"]){
   const runs=group.runs.map(r=>r[key]).filter(r=>r.n);
   const n=runs.reduce((s,r)=>s+r.n,0);
   const pooled=k=>!n||runs.some(r=>r[k]===null)?null:runs.reduce((s,r)=>s+r.n*r[k],0)/n;
   group[key]={n,first:pooled("first"),bias:pooled("bias"),last:pooled("last"),adjusted:pooled("adjusted"),
     evaluated:runs.length,improved:group.offset===null||!n?null:runs.filter(r=>r.adjusted<r.last).length};
 }
 return {training,testing,spread,noise,results};
}
if(typeof module!=="undefined")module.exports={calendarBiasStudy,calendarOffsets};

// Current errors become usable only after their target reports are released.
// Times here are absolute calendar hours. Each call is one metric and seed.
function adaptiveCalendarErrors(rows,offsets){
 const seen=new Set();
 const events=rows.map(r=>{
   const shift=offsets.get(r.id)*168;
   if(seen.has(r.id)||!Number.isSafeInteger(shift)||!Number.isSafeInteger(r.to)||
      !Number.isSafeInteger(r.release)||r.to>=32*168||r.release<32*168||r.week!==32||
      !Number.isFinite(r.after)||!Number.isFinite(r.observed))throw RangeError("Invalid week 32 score");
   seen.add(r.id);
   return {id:r.id,issued:r.to+shift,released:r.release+shift,error:r.after-r.observed};
 });
 return events.map(e=>{
   const prior=events.filter(x=>x.released<e.issued);
   const n=prior.length;
   const adjustment=n?calendarOffsets([prior.map(x=>x.error)])[0]*n/(n+10):0;
   return {...e,n,adjustment};
 });
}

function adaptiveCalendarStudy(c,spread,noise){
 const model=typeof module==="undefined"?{calendarHistories,scoreRevisions,measurements}:
   {...require("./calendar_histories"),...require("./growth")};
 const offsets=new Map(c.visits.map(v=>[v.name+"/"+v.pair,v.start-v.week]));
 const training=Array.from({length:50},(_,i)=>i),testing=training.map(i=>i+2000);
 function scores(metric,seed,generator){
   const data=model.calendarHistories(c,metric,seed,spread,generator,noise);
   return model.scoreRevisions(c,[data],data.until,[])[0].scheduled.rows.filter(r=>r.week===32);
 }
 const evaluation=Array.from({length:100},(_,i)=>3000+i);
 const split=Math.ceil(c.pairsCount/2);
 const pairs=new Map(c.visits.map(v=>[v.name+"/"+v.pair,v.pair]));
 const results=model.measurements.map(metric=>{
   const fit=training.flatMap(seed=>scores(metric,seed,"logistic").map(r=>r.after-r.observed));
   const fixed=calendarOffsets([fit])[0];
   const runs=testing.map(seed=>{
     const logistic=adaptiveCalendarErrors(scores(metric,seed,"logistic"),offsets);
     const increments=adaptiveCalendarErrors(scores(metric,seed,"increments"),offsets);
     if(logistic.length!==increments.length||logistic.some((r,i)=>["id","issued","released"].some(k=>r[k]!==increments[i][k])))
       throw Error("Unmatched evaluation schedules");
     return {seed,logistic,increments};
   });
   function summarize(key){
     const rows=runs.flatMap(r=>r[key]);
     function measures(set){
       const mean=fn=>set.length?set.reduce((n,r)=>n+Math.abs(fn(r)),0)/set.length:null;
       return {count:set.length,original:mean(r=>r.error),fixed:fixed===null?null:mean(r=>r.error+fixed),
         adaptive:mean(r=>r.error+r.adjustment)};
     }
     return {all:measures(rows),withHistory:measures(rows.filter(r=>r.n>0))};
   }
   const challenge=evaluation.map(seed=>{
     const logistic=scores(metric,seed,"logistic"),increments=scores(metric,seed,"increments");
     if(logistic.length!==increments.length||logistic.some((r,i)=>["id","to","release"].some(k=>r[k]!==increments[i][k])))
       throw Error("Unmatched challenge schedules");
     const switched=logistic.map((r,i)=>pairs.get(r.id)<=split?r:increments[i]);
     const evaluate=rows=>selectCalendarCorrections(adaptiveCalendarErrors(rows,offsets));
     return {seed,logistic:evaluate(logistic),increments:evaluate(increments),switched:evaluate(switched)};
   });
   const comparisons=["logistic","increments","switched"].map(key=>{
     const events=challenge.flatMap(run=>run[key]);
     return {key,all:calendarCorrectionScores(events),
       late:calendarCorrectionScores(events.filter(e=>pairs.get(e.id)>split))};
   });
   return {metric,horizons:crossHorizonStudy(c,metric,spread,noise,offsets,pairs,split),recency:calendarRecencyStudy(scores,offsets,pairs,split,metric),challenge,comparisons,trainingCount:fit.length,fixed,logistic:summarize("logistic"),increments:summarize("increments"),runs};
 });
 return {training,testing,evaluation,split,spread,noise,shrinkage:10,results,shift:calendarShiftStudy(c,spread,noise)};
}
if(typeof module!=="undefined")Object.assign(module.exports,{adaptiveCalendarErrors,adaptiveCalendarStudy});

// Preselected experimental rule. A zero residual supports neither direction.
function selectCalendarCorrections(events){
 return events.map(e=>{
   const earlier=events.filter(x=>x.released<e.issued);
   const positive=earlier.filter(x=>x.error>0).length;
   const negative=earlier.filter(x=>x.error<0).length;
   const support=Math.max(positive,negative);
   const reason=earlier.length<6?"too few":support*5<earlier.length*4?"mixed":"apply";
   return {...e,support,reason,selected:reason==="apply"?e.adjustment:0};
 });
}
function calendarCorrectionScores(events){
 const mean=f=>events.length?events.reduce((s,e)=>s+Math.abs(f(e)),0)/events.length:null;
 const changed=events.filter(e=>e.reason==="apply");
 const gain=e=>Math.abs(e.error)-Math.abs(e.error+e.selected);
 return {count:events.length,applied:changed.length,better:changed.filter(e=>gain(e)>0).length,
   worse:changed.filter(e=>gain(e)<0).length,tooFew:events.filter(e=>e.reason==="too few").length,
   mixed:events.filter(e=>e.reason==="mixed").length,original:mean(e=>e.error),
   adaptive:mean(e=>e.error+e.adjustment),selective:mean(e=>e.error+e.selected)};
}
if(typeof module!=="undefined")Object.assign(module.exports,{selectCalendarCorrections,calendarCorrectionScores});

// Weight by time since release in hours. The sign gate is unchanged, which
// isolates the effect of weighting corrections on identical decisions.
function calendarRecentOffset(events,issued,halfLife){
 if(!Number.isFinite(halfLife)||halfLife<=0||!Number.isSafeInteger(issued))
   throw RangeError("Invalid timing for weighted forecast");
 const rows=events.filter(x=>x.released<issued).map(x=>({
   error:x.error,weight:2**((x.released-issued)/halfLife)
 })).sort((a,b)=>a.error-b.error);
 const mass=rows.reduce((s,x)=>s+x.weight,0);
 if(!mass)return {mass:0,offset:0};
 let sum=0;
 for(const [i,x] of rows.entries()){
   sum+=x.weight;
   if(sum<mass/2)continue;
   const median=sum===mass/2&&rows[i+1]?(x.error+rows[i+1].error)/2:x.error;
   return {mass,offset:-median*mass/(mass+10)};
 }
 throw Error("No weighted median");
}

function calendarRecencyStudy(scores,offsets,pairs,split,metric){
 const seeds=Array.from({length:100},(_,i)=>4000+i);
 const keys=["logistic","increments","switched"];
 const halfLives=[168,672];
 const buckets=keys.map(()=>[]);
 for(const seed of seeds){
   const l=scores(metric,seed,"logistic"),a=scores(metric,seed,"increments");
   if(l.length!==a.length||l.some((r,i)=>["id","to","release"].some(k=>r[k]!==a[i][k])))
     throw Error("Unmatched recency schedules");
   const late=e=>pairs.get(e.id)>split;
   const switched=l.map((r,i)=>late(r)?a[i]:r);
   for(const [k,rows] of [l,a,switched].entries()){
     const events=selectCalendarCorrections(adaptiveCalendarErrors(rows,offsets));
     for(const e of events.filter(late)){
       const applied=e.reason==="apply";
       const estimates=halfLives.map(h=>applied?calendarRecentOffset(events,e.issued,h):{mass:0,offset:0});
       const weighted=estimates.map(x=>x.offset);
       const shrinkOnly=estimates.map(x=>applied?e.selected*(e.n+10)/e.n*x.mass/(x.mass+10):0);
       // Membership is inspected only for evaluation, never for correction.
       const feedback=events.filter(x=>late(x)&&x.released<e.issued).length;
       buckets[k].push({seed,id:e.id,feedback,applied,error:e.error,selected:e.selected,weighted,shrinkOnly});
     }
   }
 }
 function summarize(rows){
   const mean=f=>rows.length?rows.reduce((s,e)=>s+Math.abs(e.error+f(e)),0)/rows.length:null;
   return {count:rows.length,applied:rows.filter(e=>e.applied).length,original:mean(()=>0),
     selective:mean(e=>e.selected),shrinkOnly:halfLives.map((_,i)=>mean(e=>e.shrinkOnly[i])),weighted:halfLives.map((_,i)=>mean(e=>e.weighted[i]))};
 }
 return {seeds,halfLives,groups:keys.map((key,k)=>{
   const rows=buckets[k];
   return {key,all:summarize(rows),without:summarize(rows.filter(e=>!e.feedback)),
     with:summarize(rows.filter(e=>e.feedback)),enough:summarize(rows.filter(e=>e.feedback>=6))};
 })};
}
if(typeof module!=="undefined")Object.assign(module.exports,{calendarRecentOffset,calendarRecencyStudy});
function crossHorizonEvents(targets,shortReports,isLater){
 function correction(prior){
   return prior.length?calendarOffsets([prior.map(x=>x.error)])[0]*prior.length/(prior.length+10):0;
 }
 return targets.filter(isLater).map(target=>{
   const available=x=>x.id!==target.id&&x.released<target.issued;
   const short=shortReports.filter(available),long=targets.filter(available);
   // Group labels describe availability only. Both corrections use all eligible peers.
   const earlyAdjustment=correction(short),lateAdjustment=correction(long);
   return {id:target.id,issued:target.issued,error:target.error,earlyAdjustment,lateAdjustment,
     shortCount:short.length,longCount:long.length,shortNew:short.filter(isLater).length,longNew:long.filter(isLater).length};
 });
}
function crossHorizonStudy(c,metric,spread,noise,offsets,pairs,split){
 const model=typeof module==="undefined"?{calendarHistories,scoreRevisions}:require("./calendar_histories");
 const seeds=Array.from({length:100},(_,i)=>5000+i);
 const isLater=e=>pairs.get(e.id)>split;
 function build(seed,generator){
   const data=model.calendarHistories(c,metric,seed,spread,generator,noise);
   const targets=adaptiveCalendarErrors(model.scoreRevisions(c,[data],data.until,[])[0].scheduled.rows.filter(r=>r.week===32),offsets);
   // Include released short outcomes even if this person's week 32 outcome is absent.
   const short=data.histories.flatMap(h=>{
     const r=h.records.find(x=>x.week===24);
     if(r?.check.status!=="Scored")return [];
     return [{id:h.id,released:r.release+168*offsets.get(h.id),error:-r.check.combined.error}];
   });
   return {targets,short};
 }
 const groups=["logistic","increments","switched"].map(key=>({key,rows:[]}));
 for(const seed of seeds){
   const a=build(seed,"logistic"),b=build(seed,"increments");
   function mix(k){
     if(a[k].length!==b[k].length||a[k].some((r,i)=>r.id!==b[k][i].id||r.released!==b[k][i].released||r.issued!==b[k][i].issued))
       throw RangeError("Inconsistent report clocks");
     return a[k].map((x,i)=>isLater(x)?b[k][i]:x);
   }
   const switched={targets:mix("targets"),short:mix("short")};
   [a,b,switched].forEach(({targets,short},i)=>{
     for(const row of crossHorizonEvents(targets,short,isLater))groups[i].rows.push({seed,...row});
   });
 }
 function summarize(rows){
   const mean=f=>rows.length?rows.reduce((n,r)=>n+Math.abs(f(r)),0)/rows.length:null;
   return {count:rows.length,shortNew:rows.filter(r=>r.shortNew).length,longNew:rows.filter(r=>r.longNew).length,
     original:mean(r=>r.error),short:mean(r=>r.error+r.earlyAdjustment),long:mean(r=>r.error+r.lateAdjustment)};
 }
 return {seeds,groups:groups.map(({key,rows})=>({key,all:summarize(rows),
   shortOnly:summarize(rows.filter(r=>r.shortNew&&!r.longNew)),neither:summarize(rows.filter(r=>!r.shortNew&&!r.longNew))}))};
}
if(typeof module!=="undefined")Object.assign(module.exports,{crossHorizonEvents,crossHorizonStudy});

// Compare adjacent groups of four released reports without generator labels.
// The statistic is the largest fraction of variation explained by a split.
function reportShiftTrace(reports){
 const sorted=reports.slice().sort((a,b)=>a.released-b.released||(a.id<b.id?-1:a.id>b.id?1:0));
 const trace=[];
 for(const [j,target] of sorted.entries()){
   if(target.released>=target.deadline)continue;
   let end=j;
   while(end&&sorted[end-1].released===target.released)end--;
   if(end<8)continue;
   const prior=sorted.slice(end-8,end);
   const scores=[0,1,2].map(i=>{
     const values=prior.map(r=>r.errors[i]);
     if(!values.every(Number.isFinite))throw RangeError("Invalid report error");
     const sum=a=>a.reduce((n,x)=>n+x,0);
     const mean=sum(values)/8;
     const diff=(sum(values.slice(4))-sum(values.slice(0,4)))/4;
     const total=sum(values.map(x=>(x-mean)**2));
     return total===0?0:Math.min(1,2*diff*diff/total);
   });
   trace.push({id:target.id,issued:target.released,inputs:prior.map(r=>r.id),score:Math.max(...scores)});
 }
 return trace;
}
function shiftSource(c,spread,noise){
 const model=typeof module==="undefined"?{calendarHistories,measurements}: {...require("./calendar_histories"),...require("./growth")};
 const split=Math.ceil(c.pairsCount/2);
 const visits=new Map(c.visits.filter(v=>v.week===24).map(v=>[v.name+"/"+v.pair,v]));
 const late=id=>visits.get(id).pair>split;
 function stream(seed,generator){
   const series=model.measurements.map(m=>model.calendarHistories(c,m,seed,spread,generator,noise));
   return [...visits].flatMap(([id,v])=>{
     const reports=series.map(s=>s.histories.find(h=>h.id===id).records.find(x=>x.week===24));
     if(!reports.every(r=>r.check.status==="Scored"))return [];
     return [{id,deadline:168*(v.start+8),released:reports[0].release+168*(v.start-v.week),errors:reports.map(r=>-r.check.combined.error)}];
   });
 }
 return {stream,late,split};
}
function calendarShiftStudy(c,spread,noise){
 const {stream,late,split}=shiftSource(c,spread,noise);
 const comparison=compareShiftDetectors(stream,late);
 const scheduled=c.visits.filter(v=>v.week===32&&v.pair>split).map(v=>({id:v.name+"/"+v.pair,hour:v.start*168,site:v.site}));
 comparison.planning=shiftPlanning(comparison,scheduled);
 const calibration=Array.from({length:100},(_,i)=>6000+i);
 const testing=calibration.map(i=>i+1000);
 const controls=["logistic","increments"];
 const fits=controls.map(key=>{
   const peaks=calibration.map(seed=>reportShiftTrace(stream(seed,key))).filter(t=>t.length)
     .map(t=>Math.max(...t.map(x=>x.score))).sort((a,b)=>a-b);
   return {key,count:peaks.length,limit:peaks.length<80?null:peaks[Math.ceil(.95*peaks.length)-1]};
 });
 const threshold=fits.some(f=>f.limit===null)?null:Math.max(...fits.map(f=>f.limit));
 const groups=[...controls,"switched","reverse"].map(key=>({key,runs:[]}));
 for(const seed of testing){
   const a=stream(seed,controls[0]),b=stream(seed,controls[1]);
   if(a.length!==b.length||a.some((r,i)=>r.id!==b[i].id||r.released!==b[i].released))
     throw Error("Unmatched report streams");
   const mix=(x,y)=>x.map((r,i)=>late(r.id)?y[i]:r);
   [a,b,mix(a,b),mix(b,a)].forEach((rows,i)=>{
     const trace=reportShiftTrace(rows);
     const eligible=trace.filter(x=>late(x.id)&&x.inputs.some(late));
     const flag=x=>threshold!==null&&x.score>threshold;
     const first=eligible.find(flag);
     groups[i].runs.push({seed,checks:trace.length,eligible:eligible.length,
       any:threshold===null||!trace.length?null:trace.some(flag),
       before:threshold===null||!trace.some(x=>!x.inputs.some(late))?null:trace.some(x=>!x.inputs.some(late)&&flag(x)),
       after:threshold===null||!eligible.length?null:!!first,first:first??null});
   });
 }
 return {split,calibration,testing,fits,threshold,groups,comparison};
}
if(typeof module!=="undefined")Object.assign(module.exports,{reportShiftTrace,calendarShiftStudy});

// A standardized cumulative sum over the full prefix. Scan every candidate
// boundary with at least four observations per side, never splitting tied hours.
function cumulativeShiftScore(prior){
 const n=prior.length;
 if(n<8)return null;
 const columns=[0,1,2].map(i=>{
   const v=prior.map(x=>x.errors[i]);
   if(!v.every(Number.isFinite))throw RangeError("Invalid shift inputs");
   const mean=v.reduce((a,b)=>a+b)/n;
   const variance=v.reduce((s,x)=>s+(x-mean)**2,0)/n;
   return {v,mean,variance,sum:0};
 });
 let best=null;
 for(let k=1;k<=n-4;k++){
   for(const c of columns)c.sum+=c.v[k-1]-c.mean;
   if(k<4||prior[k-1].released===prior[k].released)continue;
   const score=columns.reduce((s,c)=>s+(c.variance?c.sum**2*n/(k*(n-k)*c.variance):0),0);
   if(!best||score>best.score)best={score,boundary:prior[k].released};
 }
 return best;
}

function compareShiftDetectors(stream,late,frozen=null,start=9000){
 const calibration=Array.from({length:100},(_,i)=>8000+i);
 const testing=calibration.map((_,i)=>start+i);
 if(frozen&&(!Number.isSafeInteger(start)||start<10000||start>4294967196||
    testing.some(seed=>frozen.testing.includes(seed)||frozen.calibration.includes(seed))))
   throw RangeError("Invalid or overlapping replication seeds");
 const controls=["logistic","increments"],methods=["rolling","cumulative"];
 function trace(rows){
   const sorted=rows.slice().sort((a,b)=>a.released-b.released||(a.id<b.id?-1:a.id>b.id?1:0));
   return reportShiftTrace(rows).flatMap(x=>{
     const prior=sorted.filter(r=>r.released<x.issued);
     const best=cumulativeShiftScore(prior);
     if(!best)return [];
     return [{id:x.id,issued:x.issued,rolling:x.score,cumulative:best.score,boundary:best.boundary,
       later:late(x.id)&&x.inputs.some(late)}];
   });
 }
 const fits=frozen?frozen.fits:controls.map(key=>{
   const traces=calibration.map(seed=>trace(stream(seed,key))).filter(t=>t.length);
   const limits=methods.map(m=>{
     const peaks=traces.map(t=>Math.max(...t.map(x=>x[m]))).sort((a,b)=>a-b);
     return peaks.length<80?null:peaks[Math.ceil(.95*peaks.length)-1];
   });
   return {key,count:traces.length,limits};
 });
 const thresholds=frozen?frozen.thresholds.slice():methods.map((_,i)=>fits.some(f=>f.limits[i]===null)?null:Math.max(...fits.map(f=>f.limits[i])));
 const groups=[...controls,"switched","reverse"].map(key=>({key,runs:[]}));
 for(const seed of testing){
   const a=stream(seed,"logistic"),b=stream(seed,"increments");
   if(a.length!==b.length||a.some((r,i)=>r.id!==b[i].id||r.released!==b[i].released||r.deadline!==b[i].deadline))
     throw RangeError("Mismatched detector clocks");
   const mix=(x,y)=>x.map((r,i)=>late(r.id)?y[i]:r);
   [a,b,mix(a,b),mix(b,a)].forEach((rows,i)=>{
     const t=trace(rows),later=t.filter(x=>x.later);
     const flags=methods.map((m,j)=>{
       const limit=thresholds[j];
       const first=limit===null?null:later.find(x=>x[m]>limit)??null;
       return {any:!t.length||limit===null?null:t.some(x=>x[m]>limit),
         after:!later.length||limit===null?null:!!first,first};
     });
     const releases=rows.filter(r=>late(r.id)).map(r=>r.released);
     groups[i].runs.push({seed,checks:t.length,eligible:later.length,flags,
       firstReport:releases.length?Math.min(...releases):null,firstCheck:later[0]?.issued??null});
   });
 }
 return {calibration,testing,methods,thresholds,fits,groups};
}
if(typeof module!=="undefined")Object.assign(module.exports,{cumulativeShiftScore,compareShiftDetectors});

// Calendar hours. The visit itself is the deadline, even if its scan is delayed.
function shiftPlanning(comparison,scheduled){
 const median=values=>{
   if(!values.length)return null;
   const a=values.slice().sort((x,y)=>x-y);
   return (a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
 };
 const leads=[0,168,336,672];
 const rows=comparison.groups.flatMap(g=>comparison.methods.map((method,i)=>{
   const ready=comparison.thresholds[i]!==null;
   const hits=g.runs.filter(r=>r.flags[i].first!==null);
   const delays=[],waits=[];
   const firstVisit=scheduled.length?Math.min(...scheduled.map(v=>v.hour)):null;
   for(const run of hits){
     const issued=run.flags[i].first.issued;
     if(!ready||!Number.isSafeInteger(run.firstReport)||!Number.isSafeInteger(run.firstCheck)||
        !Number.isSafeInteger(issued)||run.firstCheck<=run.firstReport||issued<run.firstCheck)
       throw RangeError("Inconsistent alarm timing");
     delays.push(issued-run.firstReport);
     waits.push(issued-run.firstCheck);
   }
   const windows=leads.map(hours=>{
     if(!ready||!scheduled.length)return {hours,first:null,visits:null};
     let first=0,visits=0;
     for(const r of hits){
       const issued=r.flags[i].first.issued;
       const timely=t=>issued<t&&issued+hours<=t;
       if(timely(firstVisit))first++;
       visits+=scheduled.filter(v=>timely(v.hour)).length;
     }
     return {hours,first,visits};
   });
   return {key:g.key,method,runs:g.runs.length,opportunities:g.runs.filter(r=>r.firstCheck!==null).length,
     flagged:ready?hits.length:null,medianDelay:median(delays),medianAfterCheck:median(waits),
     totalVisits:g.runs.length*scheduled.length,windows};
 }));
 return {scheduled,leads,rows};
}
if(typeof module!=="undefined")module.exports.shiftPlanning=shiftPlanning;

// One independent, fictional reserve per run. No orders or clinical actions.
function warningSupplyReplay(comparison,ledger,depot,receiving,prep,stress=null){
 const integer=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
 if(!integer(depot,1000)||!integer(receiving,1000)||!integer(prep,672)||
    !Array.isArray(ledger)||new Set(ledger.map(x=>x.site)).size!==ledger.length||
    ledger.some(x=>!x.site||!integer(x.opening,1000)||!integer(x.arrival,504)||!integer(x.capacity,1000)))
   throw RangeError("Invalid reserve or transport settings");
 const scheduled=comparison.planning.scheduled.slice().sort((a,b)=>a.hour-b.hour);
 const routes=ledger.map(({site,opening,arrival,capacity})=>({site,opening,arrival,capacity}));
 if(scheduled.some(v=>!Number.isSafeInteger(v.hour)||v.site!==null&&!routes.some(x=>x.site===v.site)))
   throw RangeError("Missing visit time or route");
 function run(first){
   const stock=new Map(routes.map(r=>[r.site,{...r,sent:0}]));
   let remaining=depot;
   const result={local:0,delivered:0,unassigned:0,noWarning:0,late:0,empty:0,routeFull:0,dockFull:0};
   for(const v of scheduled){
     if(v.site===null){result.unassigned++;continue;}
     const r=stock.get(v.site);
     if(r.opening){r.opening--;result.local++;continue;}
     if(!first){result.noWarning++;continue;}
     if(first.issued>=v.hour||first.issued+prep+r.arrival>v.hour){result.late++;continue;}
     if(!remaining){result.empty++;continue;}
     if(r.sent>=r.capacity){result.routeFull++;continue;}
     if(r.sent>=receiving){result.dockFull++;continue;}
     r.sent++;remaining--;result.delivered++;
   }
   return result;
 }
 const rows=comparison.groups.flatMap(g=>comparison.methods.map((method,i)=>{
   const ready=comparison.thresholds[i]!==null;
   const counts={};
   for(const trial of g.runs){
     const first=trial.flags[i].first;
     if(first!==null&&!Number.isSafeInteger(first.issued))throw RangeError("Invalid flag time");
     const result=run(first);
     for(const [key,n] of Object.entries(result))counts[key]=(counts[key]??0)+n;
   }
   return {key:g.key,method,total:g.runs.length*scheduled.length,counts:ready?counts:null};
 }));
 const result={routes,depot,receiving,prep,rows};
 if(stress!==null){
   result.inventory=reserveInventory(comparison,result,stress);
   if(stress.chance!==undefined)result.uncertain=uncertainSupply(comparison,result,stress);
 }
 return result;
}
if(typeof module!=="undefined")module.exports.warningSupplyReplay=warningSupplyReplay;

// A finite depot supplies fresh packs on dispatch. Plan requests by deadline.
// Opening lots are available from the first scheduled visit. A received lot
// expires exactly life hours after arrival. Competing requests go first.
function reserveInventory(comparison,base,{life,extra,interval}){
 if(![168,336,672,1680].includes(life)||![0,1,2].includes(extra)||![168,336,672].includes(interval))
   throw RangeError("Invalid inventory stress settings");
 const visits=comparison.planning.scheduled.slice().sort((a,b)=>a.hour-b.hour);
 const {routes,depot,receiving,prep}=base;
 function run(first,repeat){
   const stock=new Map(routes.map(r=>[r.site,{...r,left:r.opening,used:new Map()}]));
   let remaining=depot;
   const counts={local:0,shipped:0,missed:0,unassigned:0,competing:0,competingMissed:0,
     expired:0,unused:0,depotLeft:0,departures:0};
   function consume(r,hour,competing){
     if(r.left&&hour<visits[0].hour+life){
       r.left--;
       counts[competing?"competing":"local"]++;
       return;
     }
     if(first&&first.issued<hour&&remaining){
       const arrival=first.issued+prep+r.arrival;
       const last=repeat?Math.floor((hour-arrival)/interval):0;
       for(let round=last;round>=0;round--){
         const received=arrival+round*interval;
         if(received>hour||received+life<=hour)break;
         const used=r.used.get(round)??0;
         if(used>=Math.min(receiving,r.capacity))continue;
         r.used.set(round,used+1);
         if(!used)counts.departures++;
         remaining--;
         counts[competing?"competing":"shipped"]++;
         return;
       }
     }
     counts[competing?"competingMissed":"missed"]++;
   }
   for(const v of visits){
     if(v.site===null){counts.unassigned++;continue;}
     const r=stock.get(v.site);
     for(let j=0;j<extra;j++)consume(r,v.hour,true);
     consume(r,v.hour,false);
   }
   for(const r of stock.values())
     counts[visits.length&&visits.at(-1).hour>=visits[0].hour+life?"expired":"unused"]+=r.left;
   counts.depotLeft=remaining;
   return counts;
 }
 const rows=comparison.groups.flatMap(g=>comparison.methods.map((method,i)=>{
   function sum(repeat){
     if(comparison.thresholds[i]===null)return null;
     const total={};
     for(const t of g.runs){
       const counts=run(t.flags[i].first,repeat);
       for(const [k,v] of Object.entries(counts))total[k]=(total[k]??0)+v;
     }
     return total;
   }
   return {key:g.key,method,runs:g.runs.length,once:sum(false),repeat:sum(true)};
 }));
 return {life,extra,interval,rows};
}

// All commitments at an hour precede revelations of demand at that hour.
function reserveDecisions(visits,base,settings,first,adaptive,reveal,weight=1){
 const {life,extra,interval,forecast}=settings;
 if(!Number.isSafeInteger(interval)||interval<=0||visits.some((v,i)=>!Number.isSafeInteger(v.hour)||i&&v.hour<visits[i-1].hour))
   throw RangeError("Invalid reserve calendar");
 const counts={covered:0,missed:0,unassigned:0,other:0,otherMissed:0,expired:0,unused:0,sent:0,depotLeft:base.depot};
 const decisions=[],outcomes=[];
 if(!visits.length){counts.unused=base.routes.reduce((a,r)=>a+r.opening,0);return {counts,decisions,outcomes};}
 const start=visits[0].hour,end=visits.at(-1).hour;
 const lots=new Map(base.routes.map(r=>[r.site,[{arrive:start,expires:start+life,n:r.opening}]]));
 function take(stock,hour,n){
   for(const lot of stock)if(lot.arrive<=hour&&hour<lot.expires){
     const used=Math.min(n,lot.n);
     n-=used;lot.n-=used;
   }
   return n;
 }
 let seen=0,bursts=0,index=0;
 function observeBefore(limit){
   while(index<visits.length&&visits[index].hour<limit){
     const v=visits[index++];
     if(v.site===null){counts.unassigned++;continue;}
     const burst=reveal(v);
     seen++;bursts+=Number(burst);
     const n=burst?extra:0,stock=lots.get(v.site);
     const missed=take(stock,v.hour,n);
     counts.other+=n-missed;counts.otherMissed+=missed;
     const visit=1-take(stock,v.hour,1);
     counts[visit?"covered":"missed"]++;
     outcomes.push({id:v.id,site:v.site,hour:v.hour,visit,requests:n,filled:n-missed});
   }
 }
 if(first)for(let hour=first.issued+base.prep;hour<=end&&counts.depotLeft;hour+=interval){
   observeBefore(hour);
   const learned=(bursts+2*forecast/100)/(seen+2);
   const probability=adaptive?weight*learned+(1-weight)*forecast/100:forecast/100;
   const needs=[];
   for(const r of base.routes){
     const arrival=hour+r.arrival;
     const projected=lots.get(r.site).map(l=>({...l}));
     let cumulative=0,rounded=0,capacity=Math.min(r.capacity,base.receiving);
     for(const v of visits.slice(index)){
       if(v.site!==r.site||!capacity)continue;
       if(v.hour>=arrival+Math.min(interval,life))break;
       cumulative+=extra*probability;
       const n=1+Math.round(cumulative)-rounded;
       rounded=Math.round(cumulative);
       const missing=take(projected,v.hour,n);
       if(v.hour>=arrival&&v.hour>first.issued&&missing){
         const qty=Math.min(missing,capacity);
         needs.push({site:r.site,deadline:v.hour,arrival,qty});
         capacity-=qty;
       }
     }
   }
   const shipments=[];
   for(const need of needs.sort((a,b)=>a.deadline-b.deadline)){
     const n=Math.min(need.qty,counts.depotLeft);
     if(!n)continue;
     counts.depotLeft-=n;counts.sent+=n;
     const stock=lots.get(need.site);
     stock.push({arrive:need.arrival,expires:need.arrival+life,n});
     stock.sort((a,b)=>a.expires-b.expires);
     shipments.push({site:need.site,arrival:need.arrival,n});
   }
   decisions.push({hour,seen,bursts,probability,shipments});
 }
 observeBefore(Infinity);
 for(const stock of lots.values())for(const lot of stock)counts[lot.expires<=end?"expired":"unused"]+=lot.n;
 return {counts,decisions,outcomes};
}
function uncertainSupply(comparison,base,settings,trace=false){
 const {chance,forecast,adaptivePercent=50}=settings;
 const weights=[0,25,50,75,100];
 if(!weights.includes(adaptivePercent))throw RangeError("Invalid adaptive weight");
 if(![chance,forecast].every(x=>Number.isInteger(x)&&x>=0&&x<=100))throw RangeError("Invalid competing demand probability");
 const visits=comparison.planning.scheduled.slice().sort((a,b)=>a.hour-b.hour);
 const rows=comparison.groups.flatMap(g=>comparison.methods.map((method,i)=>{
   const row={key:g.key,method,fixed:null,adaptive:null,audit:null,blend:null,blendAudit:null,strategies:null,sensitivity:null};
   if(comparison.thresholds[i]===null)return row;
   const audit=row.audit={runs:g.runs.length,improved:0,improvedWithLoss:0,lossRuns:0,unassigned:0,groups:[],changes:[]};
   for(const site of base.routes.map(r=>r.site))for(const type of ["scheduled","competing"])
     audit.groups.push({site,type,requests:0,both:0,gained:0,lost:0,neither:0});
   if(trace)row.histories=[];
   const trials=weights.map(percent=>({
     percent,counts:{},pairs:percent===100?audit:{...audit,groups:audit.groups.map(x=>({...x})),changes:[]}
   }));
   for(const t of g.runs){
     const reveal=v=>{
         let x=2166136261;
         for(const ch of "reserve/"+t.seed+"/"+v.id)x=Math.imul(x^ch.charCodeAt(0),16777619);
         x=Math.imul(x^(x>>>16),0x7feb352d);
         x=Math.imul(x^(x>>>15),0x846ca68b);
         return ((x^(x>>>16))>>>0)/4294967296<chance/100;
     };
     let fixed;
     const filled=[];
     for(const trial of trials){
       const result=reserveDecisions(visits,base,settings,t.flags[i].first,trial.percent!==0,reveal,trial.percent/100);
       if(trace)filled.push(result.counts.covered+result.counts.other);
       if(trial.percent===0)fixed=result;
       for(const [k,v] of Object.entries(result.counts))trial.counts[k]=(trial.counts[k]??0)+v;
       trial.pairs.unassigned+=fixed.counts.unassigned;
       recordReservePairs(trial.pairs,t.seed,fixed.outcomes,result.outcomes);
     }
     if(trace)row.histories.push({seed:t.seed,filled});
   }
   const selected=trials.find(x=>x.percent===adaptivePercent);
   row.fixed=trials[0].counts;
   row.adaptive=trials[4].counts;
   row.blend=selected.counts;
   row.blendAudit=selected.pairs;
   row.sensitivity=trials.map(x=>({adaptivePercent:x.percent,...reserveMetrics(x.pairs,"blend")}));
   row.strategies=[reserveMetrics(audit,"fixed"),reserveMetrics(audit,"adaptive"),reserveMetrics(selected.pairs,"blend")];
   return row;
 }));
 return {chance,forecast,adaptivePercent,rows};
}
if(typeof module!=="undefined")module.exports.reserveDecisions=reserveDecisions;

// At each visit, competing requests consume packs in request order. A prefix
// of length min(fixed, adaptive) is served by both plans.
function recordReservePairs(audit,seed,fixed,adaptive){
 if(fixed.length!==adaptive.length)throw Error("Different visit counts");
 let gained=0,lost=0;
 for(const [i,f] of fixed.entries()){
   const a=adaptive[i];
   if(["id","site","hour","requests"].some(k=>f[k]!==a[k]))throw Error("Unpaired reserve demand");
   for(const type of ["scheduled","competing"]){
     const g=audit.groups.find(x=>x.site===f.site&&x.type===type);
     const [n,before,after]=type==="scheduled"?[1,f.visit,a.visit]:[f.requests,f.filled,a.filled];
     if(!g||![n,before,after].every(x=>Number.isInteger(x)&&x>=0&&x<=n))throw Error("Invalid paired outcome");
     g.requests+=n;g.both+=Math.min(before,after);g.neither+=n-Math.max(before,after);
     if(before===after)continue;
     const change=after-before;
     if(change>0){g.gained+=change;gained+=change;}
     else{g.lost-=change;lost-=change;}
     audit.changes.push({seed,id:f.id,site:f.site,hour:f.hour,type,before,after});
   }
 }
 if(gained>lost)audit.improved++;
 if(lost)audit.lossRuns++;
 if(gained>lost&&lost)audit.improvedWithLoss++;
}
if(typeof module!=="undefined")module.exports.recordReservePairs=recordReservePairs;

function reserveMetrics(audit,mode){
 const sites=new Map();
 let requests=0,served=0,lost=0;
 for(const g of audit.groups){
   if(!g.requests)continue;
   const site=sites.get(g.site)??{site:g.site,missed:0,requests:0};
   const n=g.both+(mode==="fixed"?g.lost:g.gained);
   served+=n;requests+=g.requests;
   if(mode!=="fixed")lost+=g.lost;
   site.requests+=g.requests;site.missed+=g.requests-n;
   sites.set(g.site,site);
 }
 const worst=[...sites.values()].sort((a,b)=>b.missed*a.requests-a.missed*b.requests)[0]??null;
 return {mode,requests,served,lost,worst};
}
if(typeof module!=="undefined")module.exports.reserveMetrics=reserveMetrics;

// Counterfactual pack demand only. Keep the warning histories and visit times intact.
function reserveStress(comparison,base,settings,index){
 const width=comparison.methods.length,i=index%width,g=comparison.groups[Math.floor(index/width)];
 if(!Number.isInteger(index)||!g||!base.routes.length)throw RangeError("Invalid stress scenario");
 if(comparison.thresholds[i]===null)return null;
 const original=comparison.planning.scheduled.slice().sort((a,b)=>a.hour-b.hour);
 let cursor=0;
 const rotated=original.map(v=>v.site===null?v:{...v,site:base.routes[cursor++%base.routes.length].site});
 const cases=[];
 for(const [layout,scheduled] of [["scheduled",original],["rotating",rotated]]){
   const subset={planning:{scheduled},methods:[comparison.methods[i]],thresholds:[comparison.thresholds[i]],
     groups:[{key:g.key,runs:g.runs.map(t=>({seed:t.seed,flags:[t.flags[i]]}))}]};
   for(const chance of [...new Set([25,settings.chance,75])].sort((a,b)=>a-b)){
     const row=uncertainSupply(subset,base,{...settings,chance},true).rows[0];
     const sites=base.routes.map(r=>({site:r.site,visits:scheduled.filter(v=>v.site===r.site).length}));
     const comparisons=[];
     for(const [j,x] of row.sensitivity.entries())for(let k=0;k<j;k++){
       const changes=row.histories.map(h=>h.filled[j]-h.filled[k]);
       const net=changes.reduce((sum,n)=>sum+n,0);
       if(net!==x.served-row.sensitivity[k].served)throw Error("Unmatched reserve totals");
       const more=changes.filter(n=>n>0).length,less=changes.filter(n=>n<0).length;
       const omitOne=changes.length<2?null:[net-Math.max(...changes),net-Math.min(...changes)];
       comparisons.push({higher:x.adaptivePercent,lower:row.sensitivity[k].adaptivePercent,
         more,same:changes.length-more-less,less,net,omitOne});
     }
     cases.push({layout,chance,sites,unassigned:row.audit.unassigned,sensitivity:row.sensitivity,histories:row.histories,comparisons});
   }
 }
 return {index,key:g.key,method:comparison.methods[i],runs:g.runs.length,cases};
}
if(typeof module!=="undefined")module.exports.reserveStress=reserveStress;


function replicateReserve(c,spread,noise,comparison,base,settings,index){
 const {stream,late}=shiftSource(c,spread,noise);
 return [10000,10100].map(start=>{
   const next=compareShiftDetectors(stream,late,comparison,start);
   next.planning=comparison.planning;
   const study=reserveStress(next,base,settings,index);
   if(!study)throw RangeError("Missing calibration");
   const group=next.groups.find(g=>g.key===study.key);
   const method=next.methods.indexOf(study.method);
   return {start,threshold:next.thresholds[method],flags:group.runs.map(t=>({seed:t.seed,first:t.flags[method].first})),study};
 });
}
if(typeof module!=="undefined")module.exports.replicateReserve=replicateReserve;

// Match histories by position within each seed block. Only first warning time
// enters reserveDecisions. The run seed controls competing demand.
function crossReserveSamples(comparison,base,settings,study){
 const method=comparison.methods.indexOf(study.method);
 const group=comparison.groups.find(g=>g.key===study.key);
 const batches=[{study,flags:group.runs.map(t=>({seed:t.seed,first:t.flags[method].first}))},...study.repeats];
 const seeds=new Set();
 for(const b of batches){
   if(b.study.index!==study.index||b.study.method!==study.method||b.study.key!==study.key||
      b.flags.length!==study.runs||!b.flags.length||b.study.cases.length!==study.cases.length)
     throw RangeError("Mismatched reserve sample");
   for(const f of b.flags){
     if(!Number.isSafeInteger(f.seed)||seeds.has(f.seed))throw RangeError("Overlapping reserve samples");
     seeds.add(f.seed);
   }
 }
 const cells=[];
 for(const [w,warning] of batches.entries())for(const [d,demand] of batches.entries()){
   const runs=demand.flags.map((f,k)=>({seed:f.seed,flags:[{first:warning.flags[k].first}]}));
   const input={planning:comparison.planning,methods:[study.method],thresholds:[comparison.thresholds[method]],groups:[{key:study.key,runs}]};
   const result=reserveStress(input,base,settings,0);
   const cases=result.cases.map((c,i)=>{
     const ref=demand.study.cases[i];
     if(c.layout!==ref.layout||c.chance!==ref.chance||c.sensitivity[0].requests!==ref.sensitivity[0].requests||
       c.histories.some((h,k)=>h.seed!==ref.histories[k].seed))throw Error("Demand changed in crossed replay");
     if(w===d&&c.histories.some((h,k)=>h.filled.some((n,j)=>n!==ref.histories[k].filled[j])))
       throw Error("Original coverage did not reproduce");
     return {layout:c.layout,chance:c.chance,requests:c.sensitivity[0].requests,served:c.sensitivity.map(x=>x.served)};
   });
   cells.push({warning:w,demand:d,cases});
 }
 return {seeds:batches.map(b=>b.flags.map(f=>f.seed)),weights:study.cases[0].sensitivity.map(x=>x.adaptivePercent),cells};
}
if(typeof module!=="undefined")module.exports.crossReserveSamples=crossReserveSamples;
