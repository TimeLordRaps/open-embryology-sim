"use strict";
const assert=require("node:assert/strict");
const {changeForecast,detectionStudy}=require("../src/individual_growth");
const inputs={anchor:{week:18,sizes:[149,125,26]},now:18,seed:73,noiseSeed:39713,batch:1,step:4,persistence:.5,
 spread:3,noise:6,headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:6,actualPersistence:.5,biasShare:.8};
const weeks=[22,26,30,34,38];
const pattern=weeks.slice(0,-1).flatMap(week=>[0,1,2].map(metric=>({week,metric})));
const config={inputs,weeks,pattern,generatedShare:.8};
function run(settings){
 const g=detectionStudy(settings);
 let step=g.next(),calls=0;
 while(!step.done){calls++;step=g.next();}
 assert.equal(calls,step.value.visits.length?20:0);
 return step.value;
}
for(const mask of [pattern,pattern.filter((_,i)=>[1,6,8,10].includes(i)),[]]){
 const readings=mask.map(({week,metric})=>inputs.anchor.sizes[metric]+(week-18)*[9,10,2][metric]);
 const forecast=changeForecast(inputs,weeks,mask);
 const rows=forecast.byVisit(readings);
 for(const row of rows){
   const prefix=mask.filter(x=>x.week<=row.week);
   const result=changeForecast(inputs,weeks,prefix)(readings.slice(0,prefix.length),true);
   const expected=result.timing.filter(t=>t.after!==null&&t.after<row.week).reduce((s,x)=>s+x.weight,0);
   assert.ok(Math.abs(row.weight-expected)<1e-12);
   assert.deepEqual(forecast.byVisit(readings.map((x,j)=>mask[j].week>row.week?x+111:x)).find(x=>x.week===row.week),row);
   assert.equal(row.eligible,row.week>26);
   if(!row.eligible)assert.equal(row.weight,0);
 }
}
assert.deepEqual(run({...config,pattern:pattern.slice(0,6)}).summary,[]);
const report=run(config);
assert.deepEqual(report.visits,[30,34]);
assert.deepEqual(run({...config,inputs:{...inputs,transition:{after:30,persistence:.6},actualPersistence:-1}}).batches,report.batches);
const early=run({...config,pattern:pattern.slice(0,9)});
for(const [i,group] of report.summary.entries()){
 assert.equal(group.count,10000);
 for(const [j,row] of group.counts.entries()){
   const previous=group.counts[j-1];
   assert.equal(row.detections+row.misses,10000);
   for(const [metric,key] of [["detections","firstDetection"],["falseAlarms","firstFalse"]]){
     assert.equal(row[key][0],early.summary[i].counts[j][metric]);
     assert.equal(row[metric],report.batches.filter(b=>b.before===group.before).reduce((s,b)=>s+b.counts[j][metric],0));
     if(previous)assert.ok(previous[metric]>=row[metric]);
   }
   console.log(group.before,row.threshold,row.detections,row.falseAlarms,row.firstDetection);
 }
}
const none=run({...config,inputs:{...inputs,changePrior:0}});
for(const group of none.summary)for(const row of group.counts)assert.equal(row.detections+row.falseAlarms,0);
assert.deepEqual(report.priorByVisit,[1/6,1/3]);
assert.deepEqual(early.priorByVisit,[1/6]);
for(const mask of [pattern,pattern.filter((_,i)=>[0,4,8,11].includes(i))]){
 const readings=mask.map(({week,metric})=>inputs.anchor.sizes[metric]+(week-18)*[9,10,2][metric]);
 const evaluate=changePrior=>changeForecast({...inputs,changePrior},weeks,mask).byVisit(readings);
 const baseline=evaluate(.5);
 for(const prior of [0,.2,.5,.95,1]){
   for(const [i,row] of evaluate(prior).entries()){
     assert.equal(row.logBayesFactor,baseline[i].logBayesFactor);
     if(!row.eligible){assert.equal(row.logBayesFactor,null);continue;}
     // Unchanged and future-switch models share the same likelihood before
     // their boundary. Posterior odds divided by prior odds must agree.
     const pastPrior=prior*(row.week-26)/12;
     if(pastPrior>0){
       const logOdds=x=>Math.log(x)-Math.log1p(-x);
       assert.ok(Math.abs(logOdds(row.weight)-logOdds(pastPrior)-row.logBayesFactor)<1e-9);
     }
   }
 }
}
for(const [i,group] of report.summary.entries()){
 assert.deepEqual(group.evidenceCounts,none.summary[i].evidenceCounts);
 for(const [j,row] of group.evidenceCounts.entries()){
   assert.equal(row.detections+row.misses,group.count);
   for(const [key,timing] of [["detections","firstDetection"],["falseAlarms","firstFalse"]]){
     assert.equal(row[timing][0],early.summary[i].evidenceCounts[j][key]);
     assert.equal(row[key],report.batches.filter(b=>b.before===group.before).reduce((s,b)=>s+b.evidenceCounts[j][key],0));
     if(j)assert.ok(row[key]<=group.evidenceCounts[j-1][key]);
   }
   console.log("Evidence",group.before,row.threshold,row.detections,row.falseAlarms,row.firstDetection);
 }
}
const {matchedDetection}=require("../src/individual_growth");
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,a+" vs "+b);
for(const [i,group] of report.summary.entries()){
 for(const [j,row] of group.matched.entries()){
   for(const field of ["weight","logBayesFactor"]){
     const score=row[field];
     const {rule}=score;
     close((rule.above+rule.tied*rule.tieFraction)/rule.calibrationCount,row.target);
     assert.equal(score.heldOut.length,5);
     for(const fold of score.heldOut)assert.equal(fold.rule.calibrationCount,8000);
     close(score.heldOutFalseAlarmRate,score.heldOut.reduce((sum,b)=>sum+b.falseAlarms,0)/10000);
     close(score.heldOutDetectionRate,score.heldOut.reduce((sum,b)=>sum+b.detections,0)/10000);
   }
   // At one eligible visit the two scores are monotone transformations.
   const single=early.summary[i].matched[j];
   close(single.weight.detectionRate,single.logBayesFactor.detectionRate);
   close(single.weight.heldOutDetectionRate,single.logBayesFactor.heldOutDetectionRate);
   const zero=none.summary[i].matched[j];
   close(zero.weight.detectionRate,row.target);
   close(zero.weight.heldOutFalseAlarmRate,row.target);
   assert.deepEqual(zero.logBayesFactor,row.logBayesFactor);
   console.log("Matched",group.before,row.target,...[row.weight,row.logBayesFactor].flatMap(r=>[r.detectionRate,r.heldOutFalseAlarmRate,r.heldOutDetectionRate]));
 }
}
const score=x=>({weight:x,logBayesFactor:x});
const pairs=[1,2,3].map(index=>({index,constant:[.1,.2,.2,.3].map(score),switched:[.1,.3,.4,.4].map(score)}));
const example=matchedDetection(pairs).at(-1).weight;
close(example.rule.tieFraction,.4);
close(example.detectionRate,.6);
const altered=structuredClone(pairs);
altered[0].constant=altered[0].constant.map(()=>score(.9));
const test=matchedDetection(altered).at(-1).weight;
assert.deepEqual(test.heldOut[0].rule,example.heldOut[0].rule);
assert.equal(test.heldOut[0].falseAlarms,4);
assert.throws(()=>matchedDetection([pairs[0],pairs[0]]),RangeError);
assert.throws(()=>matchedDetection([pairs[0],{...pairs[1],switched:[]}]),RangeError);
// Independently count histories that outrank the last admitted control.
// The two score orderings deliberately disagree in this fixture.
const ranked=Array.from({length:5},(_,i)=>({index:i+1,
 constant:Array.from({length:80},(_,j)=>({weight:(j*5+i)/400,logBayesFactor:-(j*5+i)})),
 switched:Array.from({length:80},(_,j)=>({weight:(j+.5)/80,logBayesFactor:-j-.25}))}));
const measures=matchedDetection(ranked);
assert.deepEqual(measures,matchedDetection(ranked.map(b=>({...b,constant:b.constant.slice().reverse(),switched:b.switched.slice().reverse()}))));
for(const row of measures){
 for(const field of ["weight","logBayesFactor"]){
   const controls=ranked.flatMap(b=>b.constant);
   const cases=ranked.flatMap(b=>b.switched);
   const admitted=cases.filter(x=>controls.filter(y=>y[field]>x[field]).length<controls.length*row.target);
   close(row[field].detectionRate,admitted.length/cases.length);
 }
}
const {readingSchedules,scheduleStudy}=require("../src/individual_growth");
function compareSchedules(settings){
 const run=scheduleStudy(settings);
 let next=run.next(),steps=0;
 while(!next.done){steps++;next=run.next();}
 assert.equal(steps,next.value.schedules.length?30:0);
 return next.value;
}
const study=compareSchedules(config);
assert.equal(study.schedules.length,9);
assert.equal(compareSchedules({...config,pattern:pattern.slice(0,6)}).schedules.length,0);
const [full,firstVisit,lastVisit]=study.schedules;
assert.deepEqual(firstVisit.byMetric,lastVisit.byMetric);
assert.deepEqual(firstVisit.visits,[22,26,30]);
assert.deepEqual(lastVisit.visits,[22,26,34]);
for(const [i,group] of report.summary.entries()){
 assert.deepEqual(full.results[i].matched,group.matched);
 assert.deepEqual(firstVisit.results[i].matched,early.summary[i].matched);
}
for(const item of study.schedules){
 assert.equal(item.indices.length,item.readings);
 assert.equal(item.byMetric.reduce((a,b)=>a+b),item.readings);
 console.log("ACCESS",item.label,item.visits.length,item.readings,...item.results.flatMap(g=>{
   const m=g.matched.find(x=>x.target===.05).logBayesFactor;
   return [m.detectionRate,m.heldOutDetectionRate,m.heldOutFalseAlarmRate];
 }));
}
const partial=pattern.filter((_,i)=>![6,11].includes(i));
const reduced=readingSchedules(partial,26).schedules;
assert.deepEqual(reduced[1].byMetric,[2,3,2]);
assert.deepEqual(reduced[2].byMetric,reduced[1].byMetric);
assert.ok(reduced.every(s=>s.indices.every(i=>partial[i])));
const disjoint=readingSchedules([pattern[6],pattern[11]],26);
assert.match(disjoint.timing,/no measurement in common/);
assert.equal(disjoint.schedules.length,3);
const single=readingSchedules([pattern[11]],26);
assert.equal(single.schedules.length,1);
const {scoreFirstFlag}=require("../src/individual_growth");
const rule={cutoff:.5,tieFraction:.25};
const flag=(early,late)=>scoreFirstFlag([{week:26,eligible:false,weight:1},{week:30,eligible:true,weight:early},{week:34,eligible:true,weight:late}],"weight",rule,30);
assert.deepEqual(flag(.9,1),{early:1,detected:0});
assert.deepEqual(flag(.5,.5),{early:.25,detected:0});
assert.deepEqual(flag(.5,.7),{early:.25,detected:.75});
assert.deepEqual(flag(.1,.5),{early:0,detected:.25});
assert.deepEqual(study.boundaries,[26,30,34]);
for(const schedule of study.schedules)for(const direction of schedule.results){
 const [start,middle,end]=direction.byBoundary;
 assert.equal(end.scores,null);
 assert.deepEqual(end.later,[]);
 assert.equal(middle.scores===null,!schedule.visits.includes(34));
 for(const [j,target] of direction.matched.entries())for(const method of ["weight","logBayesFactor"]){
   const score=start.scores[j][method];
   assert.equal(score.early,0);
   assert.equal(score.detected,target[method].heldOutDetectionRate);
   if(!middle.scores)continue;
   const later=middle.scores[j][method];
   assert.equal(later.falseAlarm,score.falseAlarm);
   assert.ok(later.early+later.detected<=1);
   assert.ok(later.early<=score.falseAlarm+1e-10);
   if(!schedule.visits.includes(30))assert.equal(later.early,0);
 }
 const stats=middle.scores?.find(row=>row.target===.05).logBayesFactor;
 console.log("TIMING",schedule.label,direction.before,stats?.detected,stats?.early,stats?.falseAlarm);
}
const {weightedSchedules}=require("../src/individual_growth");
for(const invalid of [[],[0,0,0],[1,2,-1],[1,2,Infinity],[1,NaN,0],[1,,2],["1",2,3],null])
 assert.throws(()=>weightedSchedules(study,invalid),RangeError);
const equal=study.unknownTiming;
assert.deepEqual(equal.schedules,weightedSchedules(study,[50,50,50]).schedules);
const lateOnly=weightedSchedules(study,[0,0,1]);
const uneven=weightedSchedules(study,[2,3,5]);
for(const [k,s] of study.schedules.entries())for(const [i,r] of s.results.entries()){
 const [a,b]=r.byBoundary;
 for(const [j,t] of r.matched.entries())for(const method of ["weight","logBayesFactor"]){
   const score=m=>m.schedules[k].results[i].scores[j][method];
   const v=score(uneven);
   close(v.detected+v.early+v.unflagged+v.noFollowUp,1);
   close(v.noFollowUp,b.scores ? 0.5:0.8);
   close(v.detected,.2*a.scores[j][method].detected+.3*(b.scores?.[j][method].detected??0));
   close(v.early,.3*(b.scores?.[j][method].early??0));
   close(v.conditionalDetection,v.detected/(1-v.noFollowUp));
   assert.equal(v.falseAlarm,t[method].heldOutFalseAlarmRate);
   assert.equal(score(lateOnly).conditionalDetection,null);
   assert.equal(score(lateOnly).detected,0);
   assert.equal(score(lateOnly).noFollowUp,1);
   if((k===1||k===2)&&method==="logBayesFactor"&&t.target===.05)
     console.log("MIX",s.label,r.before,score(equal).detected,score(equal).conditionalDetection);
 }
}

const {scheduleSensitivity}=require("../src/individual_growth");
const limits={visits:3,readings:9,target:.05,detector:"logBayesFactor",shift:.25};
for(const invalid of [{shift:-.1},{shift:1.1},{visits:-1},{readings:3.1},{target:0},{detector:"other"}])
 assert.throws(()=>scheduleSensitivity(study,{...limits,...invalid}),RangeError);
assert.equal(scheduleSensitivity(study,{...limits,readings:8}).directions[0].rows.length,0);
for(const shift of [0,.25,1])for(const detector of ["weight","logBayesFactor"]){
 const budget=scheduleSensitivity({...study,unknownTiming:lateOnly},{...limits,shift,detector});
 for(const [i,{rows}] of budget.directions.entries()){
   assert.deepEqual(rows.map(r=>r.label),[firstVisit.label,lastVisit.label]);
   const maxima=[0,0];
   for(let a=0;a<=10;a++)for(let b=0;b<=10-a;b++){
     const trial=weightedSchedules(study,[shift*a,shift*b,10-shift*(a+b)]);
     const rates=trial.schedules.slice(1,3).map(s=>s.results[i].scores.find(x=>x.target===.05)[detector].detected);
     rates.forEach((rate,k)=>maxima[k]=Math.max(maxima[k],Math.max(...rates)-rate));
   }
   rows.forEach((r,k)=>{
     close(r.worstGap,maxima[k]);
     assert.equal(r.captured,0);
     if(!shift)assert.equal(r.witness,null);
   });
 }
}
for(const shift of [0,.25,1]){
 const rows=scheduleSensitivity(study,{...limits,shift}).directions[0].rows;
 console.log("BUDGET",shift,rows.map(r=>[r.label,r.captured,r.worstGap,r.witness?.after]));
}

const pricing={visit:4,head:2,abdomen:5,femur:1,budget:36};
const priced=(changes={},caps={})=>scheduleSensitivity(study,{...limits,...caps,pricing:{...pricing,...changes}});
for(const invalid of [{visit:null},{head:-1},{abdomen:undefined},{femur:1.1},{budget:"36"},{head:Number.MAX_SAFE_INTEGER}])
 assert.throws(()=>priced(invalid),RangeError);
assert.equal(priced({}, {visits:2}).costs.minimum,null);
assert.equal(priced({budget:35}).directions[0].rows.length,0);
assert.equal(priced({budget:35}).costs.minimum,36);
assert.equal(priced({budget:35}).costs.ledger[1].shortfall,1);
assert.deepEqual(priced().directions,scheduleSensitivity(study,limits).directions);
assert.deepEqual(priced().costs.ledger[1].charges,{visit:12,head:6,abdomen:15,femur:3});
const roomy={visits:4,readings:12};
const free=priced({visit:0,head:0,abdomen:0,femur:0,budget:0},roomy);
assert.equal(free.costs.minimum,0);
assert.deepEqual(free.directions,scheduleSensitivity(study,{...limits,...roomy}).directions);
for(let budget=0;budget<=48;budget++){
 const result=priced({budget},roomy);
 const fits=[];
 for(const [k,s] of study.schedules.entries()){
   const selected=s.indices.map(i=>pattern[i]);
   const expected=new Set(selected.map(x=>x.week)).size*4+selected.reduce((n,x)=>n+[2,5,1][x.metric],0);
   assert.equal(result.costs.ledger[k].cost,expected);
   if(expected<=budget)fits.push(s.label);
 }
 for(const direction of result.directions){
   assert.deepEqual(direction.rows.map(r=>r.label),fits);
   assert.ok(direction.rows.every(r=>!r.witness||fits.includes(r.witness.competitor)));
 }
}
const cheapest=priced({budget:20},roomy);
assert.deepEqual(cheapest.directions[0].rows.map(r=>r.label),["Femur only"]);
assert.equal(cheapest.directions[0].rows[0].worstGap,0);
console.log("Cost sweep passed",priced({},roomy).costs.ledger.map(r=>[r.label,r.cost]));
