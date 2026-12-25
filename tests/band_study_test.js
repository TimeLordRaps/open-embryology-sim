"use strict";
const assert=require("node:assert/strict");
const {calibrateGrowthBands,calendarHistories,calendarFutures}=require("../src/calendar_histories");
const {measurements}=require("../src/growth");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const c=scanCalendar([0,1].map(()=>Array(4).fill(firstPlan)),0,50,6,0,false,null,20);
const run=(metric,fit,test,repeat)=>calibrateGrowthBands(c,metric,2,5,4,fit,test,repeat);
assert.throws(()=>run(measurements[0],[1],[2],[1]),RangeError);
assert.throws(()=>run(measurements[0],[1],[2],[2]),RangeError);
assert.throws(()=>run(measurements[0],[1],[2],[3,3]),RangeError);
assert.throws(()=>run(measurements[0],[1],[1]),RangeError);
assert.throws(()=>run(measurements[0],[],[2]),RangeError);
const empty=calibrateGrowthBands({...c,visits:[]},measurements[0],2,5,4,[1],[2]);
assert(empty.bands.every(b=>b.scale===null&&b.evaluation.adjusted===null));
for(const metric of measurements){
 const fresh=[15000,15001,15002];
 const study=run(metric,undefined,undefined,fresh);
 const standalone=run(metric,study.fit,fresh);
 assert.deepEqual(study.replication.bands,standalone.bands);
 assert.deepEqual(study.scanRule,standalone.scanRule);
 assert(study.scanRule.training>=20);
 for(const sample of [study,study.replication])for(const b of sample.bands)for(const trial of b.afterRelease){
   const {reports,crossScan:x}=trial;
   assert.equal(x.excluded+x.misses.total+x.noMiss.total,reports.length);
   for(const [outcome,g] of [[true,x.misses],[false,x.noMiss]]){
     const eligible=reports.filter(r=>r.missed===outcome&&r.contrast!==null&&r.surprise!==null);
     assert.equal(eligible.length,g.total);
     assert.equal(g.both+g.gained,eligible.filter(r=>r.contrast>study.scanRule.contrast).length);
     assert.equal(g.both+g.lost,eligible.filter(r=>r.surprise>study.scanRule.current).length);
   }
   if(b.near&&trial.lateNoise===10)console.log("contrast",metric,reports[0].seed,...[x.misses,x.noMiss].map(g=>[g.both+g.lost,g.both+g.gained,g.total].join("/")),x.excluded);
 }
 assert.deepEqual(study.warning,standalone.warning);
 for(const [i,b] of study.replication.bands.entries()){
   assert.equal(b.scale,study.bands[i].scale);
   for(const row of b.afterRelease)assert(row.reports.every(r=>fresh.includes(r.seed)));
 }
 for(const b of [study.bands[0],study.replication.bands[0]]){
   const row=b.afterRelease.find(r=>r.lateNoise===10);
   const series=row.shared[0];
   console.log("replication",metric,row.reports[0].seed,series.map(x=>{
     const {misses:m,noMiss:n}=x.repeated;
     return [m.both+m.gained,m.total,n.both+n.gained,n.total].join("/");
   }).join(" "));
 }
 const alternate=run(metric,study.fit,[14000]);
 assert.deepEqual(study.warning,alternate.warning);
 assert(study.warning.threshold>0);
 for(const band of study.bands)for(const trial of band.afterRelease){
   const reports=trial.reports;
   for(const [i,series] of trial.shared.entries()){
     const limit=[study.warning.threshold,study.warning.historyThreshold][i];
     for(const [j,x] of series.entries()){
       assert.equal(x.cutoff,limit);
       assert.equal(x.percent,j*25);
       for(const key of ["paired","repeated"]){
         const group=reports.filter(r=>key==="paired"||r.count>=2);
         const eligible=group.filter(r=>r.surprise!==null&&r.accumulated!==null&&r.missed!==null);
         assert.equal(x[key].excluded,group.length-eligible.length);
         for(const [missed,g] of [[true,x[key].misses],[false,x[key].noMiss]]){
           const matched=eligible.filter(r=>r.missed===missed);
           const before=r=>r.surprise>limit;
           const after=r=>((4-j)*r.surprise+j*r.accumulated)/4>limit;
           assert.equal(g.total,matched.length);
           assert.equal(g.both,matched.filter(r=>before(r)&&after(r)).length);
           assert.equal(g.gained,matched.filter(r=>!before(r)&&after(r)).length);
           assert.equal(g.lost,matched.filter(r=>before(r)&&!after(r)).length);
           assert.equal(g.neither,matched.filter(r=>!before(r)&&!after(r)).length);
           if(!j)assert.equal(g.gained+g.lost,0);
         }
       }
     }
     if(band.near&&trial.lateNoise===10)console.log("shared",metric,i,series.map(x=>{
       const {misses:m,noMiss:n}=x.repeated;
       return [m.both+m.gained,n.both+n.gained].join("/");
     }).join(" "));
   }
   for(const key of ["paired","repeated"]){
     const rows=reports.filter(r=>key==="paired"||r.count>=2);
     const x=trial[key];
     assert.equal(x.excluded+x.misses.total+x.noMiss.total,rows.length);
     for(const [missed,g] of [[true,x.misses],[false,x.noMiss]]){
       assert.equal(g.both+g.gained+g.lost+g.neither,g.total);
       const matched=rows.filter(r=>r.missed===missed&&r.flagged!==null&&r.historyFlag!==null);
       assert.equal(g.both+g.gained,matched.filter(r=>r.historyFlag).length);
       assert.equal(g.both+g.lost,matched.filter(r=>r.flagged).length);
     }
     if(band.near&&trial.lateNoise===10)console.log("comparison",metric,key,JSON.stringify(x));
   }
   assert.equal(reports.reduce((n,r)=>n+r.targets,0),trial.count);
   assert.equal(new Set(reports.map(r=>JSON.stringify([r.seed,r.id,r.issued]))).size,reports.length);
   for(const r of reports)assert.equal(r.flagged,r.surprise===null?null:r.surprise>study.warning.threshold);
   const counts=[true,false,null].map(flag=>{
     const rows=reports.filter(r=>r.flagged===flag);
     return rows.filter(r=>r.missed).length+"/"+rows.length;
   });
   console.log("warning",metric,band.near,trial.lateNoise,...counts);
 }
 assert.deepEqual(study.bands.map(b=>b.scale),alternate.bands.map(b=>b.scale));
 for(const band of study.bands){
   const e=band.evaluation;
   assert.deepEqual(band.afterRelease.map(r=>r.lateNoise),[0,5,10]);
   assert.equal(new Set(band.afterRelease.map(r=>r.count)).size,1);
   console.log(metric,band.near?"near":"far",band.afterRelease.map(r=>[r.count,r.original.inside,r.adjusted.inside,r.adjusted.meanScore.toFixed(2)]));
   assert.equal(e.count,band.bySeed.reduce((n,s)=>n+s.count,0));
   console.log(metric,band.near?"near":"far",e.count,...[e.original,e.adjusted].flatMap(r=>[(100*r.inside/e.count).toFixed(1),r.meanWidth.toFixed(2),r.meanScore.toFixed(2)]));
 }
}
// Independently regenerate noiseless measurements for every projected week.
const metric=measurements[0],result=run(metric,[7],[8]);
function rows(seed,later=null){
 const histories=calendarHistories(c,metric,seed,2,"logistic",5);
 if(later!==null){
   const replacement=calendarHistories(c,metric,seed,2,"logistic",later);
   histories.histories.forEach((h,i)=>h.records.forEach((r,j)=>{
     if(r.week>=24)r.observed=replacement.histories[i].records[j].observed;
   }));
 }
 const people=calendarFutures(histories,4).people;
 const visits=people.flatMap(p=>{
   const v=c.visits.find(v=>v.name+"/"+v.pair===p.id);
   return [...new Set(p.updates.flatMap(u=>u.points.map(t=>t.week)))].sort((a,b)=>a-b).map(week=>({...v,week,start:week,release:week*168}));
 });
 const direct=calendarHistories({weeks:true,visits,rows:[{now:41*168}],maxHours:0,hold:0},metric,seed,2,"logistic",0);
 return people.flatMap(p=>p.updates.flatMap(u=>u.points.map(t=>({...t,id:p.id,issued:u.issued,exposed:u.inputs.some(w=>w>=24),near:t.week*168-u.issued<=1344,
   size:direct.histories.find(h=>h.id===p.id).records.find(r=>r.week===t.week).observed}))));
}
const fit=rows(7),test=rows(8);
for(const b of result.bands){
 const ratios=fit.filter(p=>p.near===b.near).map(p=>Math.abs(2*p.size-p.low-p.high)/(p.high-p.low)).sort((a,b)=>a-b);
 assert(Math.abs(b.scale-ratios[Math.ceil(ratios.length*.8)-1])<1e-10);
 const items=test.filter(p=>p.near===b.near);
 for(const [scale,s] of [[1,b.evaluation.original],[b.scale,b.evaluation.adjusted]]){
   let sum=0,inside=0,width=0;
   for(const p of items){
     const extra=(scale-1)*(p.high-p.low)/2;
     const l=p.low-extra,h=p.high+extra;
     if(l<=p.size&&p.size<=h)inside++;
     width+=h-l;
     sum+=h-l+10*Math.max(l-p.size,0,p.size-h);
   }
   assert.equal(inside,s.inside);
   assert(Math.abs(sum/items.length-s.meanScore)<1e-10);
   assert(Math.abs(width/items.length-s.meanWidth)<1e-10);
 }
}

for(const later of [0,5,10]){
 const shifted=rows(8,later);
 for(const b of result.bands){
   const items=shifted.filter(p=>p.exposed&&p.near===b.near);
   const row=b.afterRelease.find(r=>r.lateNoise===later);
   assert.equal(row.count,items.length);
   for(const r of row.reports){
     const group=items.filter(t=>t.id===r.id&&t.issued===r.issued);
     assert.equal(group.length,r.targets);
     assert.equal(r.missed,group.some(t=>Math.abs(2*t.size-t.low-t.high)>(t.high-t.low)*b.scale));
   }
   for(const [scale,summary] of [[1,row.original],[b.scale,row.adjusted]]){
     const margins=items.map(p=>(p.high-p.low)*scale-Math.abs(2*p.size-p.low-p.high));
     assert.equal(summary.inside,margins.filter(x=>x>=0).length);
     const penalty=margins.reduce((n,x)=>n+5*Math.max(0,-x),0)/items.length;
     assert(Math.abs(summary.meanScore-summary.meanWidth-penalty)<1e-9);
   }
 }
}
assert.throws(()=>calendarHistories(c,metric,42,2,"logistic",5,11),RangeError);
assert(empty.bands.every(b=>b.afterRelease.every(r=>!r.count&&r.adjusted===null)));

const {reportSurprise}=require("../src/calendar_histories");
const check=(release,error)=>({release,status:"Available",check:{status:"Scored",combined:{error},estimate:{combined:{deviation:2}}}});
assert.equal(reportSurprise([check(2,9),check(3,-4),check(3,2),check(4,100)],3),2);
assert.equal(reportSurprise([check(3,0)],3),0);
assert.equal(reportSurprise([check(4,100),{...check(3,20),status:"Pending"}],3),null);
assert.equal(empty.warning.threshold,null);
const sparse=calibrateGrowthBands(scanCalendar([0,1].map(()=>Array(4).fill(firstPlan)),0,50,6,0,false,null,2),metric,2,5,4,[7],[8]);
assert.equal(sparse.warning.threshold,null);
assert(sparse.bands[0].afterRelease[0].reports.length>0);
assert(sparse.bands[0].afterRelease.every(x=>x.reports.every(r=>r.flagged===null)));

const raw=calendarHistories(c,metric,7,2,"logistic",5);
const errors=[];
for(const h of raw.histories){
 for(const r of h.records){
   if(r.week<24||r.check.status!=="Scored")continue;
   const prediction=r.check.estimate.combined;
   errors.push(Math.abs(prediction.mean-r.observed)/prediction.deviation);
 }
}
errors.sort((a,b)=>a-b);
assert.equal(result.warning.training,errors.length);
assert.equal(result.warning.threshold,errors[Math.ceil(.9*errors.length)-1]);

const {accumulatedSurprise,compareWarnings}=require("../src/calendar_histories");
const history=[check(2,6),check(3,8),check(3,1),check(5,500)];
assert.deepEqual(accumulatedSurprise(history,2),{count:1,accumulated:3});
assert.deepEqual(accumulatedSurprise(history,4),{count:2,accumulated:null});
assert(Math.abs(accumulatedSurprise(history,3).accumulated-Math.sqrt(12.5))<1e-12);
assert.deepEqual(accumulatedSurprise(history,3),accumulatedSurprise(history.slice(0,3).reverse(),3));
assert.equal(compareWarnings([{flagged:null,historyFlag:false,missed:true}]).excluded,1);
assert.equal(sparse.warning.historyThreshold,null);
const cumulative=[];
for(const h of raw.histories){
 const prior=[];
 for(const r of h.records.slice().sort((a,b)=>a.release-b.release)){
   if(r.check.status!=="Scored")continue;
   prior.push((r.check.combined.error/r.check.estimate.combined.deviation)**2);
   if(r.week>=24)cumulative.push(Math.sqrt(prior.reduce((a,b)=>a+b,0)/prior.length));
 }
}
cumulative.sort((a,b)=>a-b);
assert(Math.abs(cumulative[Math.ceil(.9*cumulative.length)-1]-result.warning.historyThreshold)<1e-12);

const {sharedWarningCutoff}=require("../src/calendar_histories");
const first=[{surprise:2,accumulated:2,count:1,missed:true}];
for(const percent of [0,25,50,75,100]){
 assert.equal(sharedWarningCutoff(first,2,percent).paired.misses.neither,1);
 assert.equal(sharedWarningCutoff(first,1,percent).paired.misses.both,1);
 assert.equal(sharedWarningCutoff(first,null,percent).paired.excluded,1);
 assert.equal(sharedWarningCutoff(first,2,percent).repeated.misses.total,0);
}
assert.throws(()=>sharedWarningCutoff([],NaN,50),RangeError);
assert.throws(()=>sharedWarningCutoff([],1,101),RangeError);

const {scanContrast}=require("../src/calendar_histories");
const block=(error,week=24,release=12,id="A")=>new Map([[id,[{...check(release,error),week}]]]);
const triple=[block(6),block(-2),block(4)];
assert.equal(scanContrast(triple,"A",12),2.5);
for(const missing of [block(1,32),block(1,24,13),block(1,24,12,"B"),new Map()])
 assert.equal(scanContrast([triple[0],triple[1],missing],"A",12),null);
triple[2].get("A").push({...check(14,9999),week:32});
assert.equal(scanContrast(triple,"A",12),2.5);
triple[2].get("A")[1].release=12;
assert.equal(scanContrast(triple,"A",12),null);
triple[0].get("A").push({...check(12,2),week:32});
triple[1].get("A").unshift({...check(12,2),week:32});
assert.equal(scanContrast(triple,"A",12),2499.25);
assert.equal(sparse.scanRule.contrast,null);
assert(sparse.bands[0].afterRelease.every(t=>t.reports.length===t.crossScan.excluded));
