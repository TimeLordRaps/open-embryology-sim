"use strict";
const assert=require("node:assert/strict");
const {calendarUncertainty,individualGrowth,readingSchedules,sharedCalendar}=require("../src/individual_growth");
const {interval}=require("../src/velocity");
const inputs={anchor:{week:18,sizes:[149,125,26]},step:4,seed:73,noise:3,spread:3,persistence:.5,
 headAbdomen:.8,headFemur:.6,residual:.5,readingNoise:[2,5,3],biasShare:.8};
const weeks=[22,26,30,34,38];
const pattern=weeks.slice(0,-1).flatMap(week=>[0,1,2].map(metric=>({week,metric})));
const {schedules}=readingSchedules(pattern,26);
const report={settings:{inputs,weeks,pattern},schedules,boundaries:[26,30,34]};
const ledger=schedules.map(s=>({cost:4*s.visits.length+s.readings,fits:true}));
const site=opts=>sharedCalendar(report,{costs:{ledger}},{intake:10,weeks:8,slots:15,readings:60,funds:2500,...opts});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+" vs "+b);
const span=r=>r.high-r.low;
for(const persistence of [-1,-.5,0,.5,1]){
 inputs.persistence=persistence;
 const simulated=site({delay:0,closure:23});
 const results=calendarUncertainty(report,simulated);
 for(const [k,s] of schedules.entries()){
   const observations=s.indices.map(i=>({...pattern[i],value:i+3}));
   const model=individualGrowth(inputs,weeks,observations,false);
   const plan=simulated.plans[k];
   const totals=results.plans[k].metrics;
   totals.forEach((r,m)=>close(r.planned,span(model.updated.at(-1).sizes[m])));
   for(const key of ["fixed","rotating"]){
     const access=key==="fixed"?plan.access:plan.rotating;
     const means=[0,0,0];
     for(const path of access.paths){
       const included=observations.filter(o=>path.actual.includes(o.week));
       const final=individualGrowth(inputs,weeks,included,false).updated.at(-1);
       final.sizes.forEach((r,m)=>means[m]+=span(r)*path.count/simulated.histories);
     }
     means.forEach((value,m)=>close(value,totals[m][key]));
   }
 }
}
inputs.persistence=.5;
// Two delayed readings. Directly invert their two-by-two covariance matrix,
// including shared observation bias and fractional growth increments.
const single={settings:{inputs,weeks,pattern:[{week:22,metric:0},{week:30,metric:0}]},
 schedules:[{label:"Pair",indices:[0,1]}]};
function delayed(actual){
 const item={scheduled:[22,30],paths:[{firstRank:1,start:0,count:1,actual}]};
 return calendarUncertainty(single,{histories:1,plans:[{label:"Pair",access:item,rotating:item}]}).plans[0].metrics[0].fixed;
}
function covariance(a,b){
 const scales=w=>weeks.map(end=>interval("Head Circumference",end-4,end).spread*Math.min(4,Math.max(0,w-end+4)));
 let value=9;
 scales(a).forEach((x,i)=>scales(b).forEach((y,j)=>value+=x*y*.5**Math.abs(i-j)));
 return value;
}
for(const a of [22,23,24,25])for(const b of [30,31,32,33]){
 const A=covariance(a,a)+4,B=covariance(b,b)+4,C=covariance(a,b)+3.2;
 const x=covariance(a,38),y=covariance(b,38);
 const variance=covariance(38,38)-(B*x*x+A*y*y-2*C*x*y)/(A*B-C*C);
 close(delayed([a,b]),2*1.2815515655446004*Math.sqrt(variance));
}
close(delayed([null,38]),delayed([null,null]));
const empty=calendarUncertainty(report,site({slots:0}));
for(const plan of empty.plans)plan.metrics.forEach((r,m)=>{
 close(r.fixed,empty.noReadings[m]);
 close(r.rotating,empty.noReadings[m]);
 assert.equal(r.unchanged,80);
});
console.log("On-time, missing and fractional readings passed");
console.log(calendarUncertainty(report,site({closure:23})).plans[1]);

const disrupted=site({delay:2,closure:23});
const configured=(overrides={},generatedShare=.8)=>({...report,settings:{...report.settings,generatedShare,
 inputs:{...inputs,readingNoise:[3,3,3],actualNoise:3,actualPersistence:.5,...overrides}}});
const matched=calendarUncertainty(configured(),disrupted);
const mismatch=calendarUncertainty(configured({actualNoise:6,actualPersistence:-.8},.2),disrupted);
assert.deepEqual(matched.plans.map(p=>p.metrics),mismatch.plans.map(p=>p.metrics));
for(const plan of matched.plans)for(const [i,row] of plan.performance.entries()){
 for(const key of ["planned","fixed","rotating"]){
   close(row[key].coverage,.8);
   close(row[key].absoluteError,plan.metrics[i][key]/(2*1.2815515655446004)*Math.sqrt(2/Math.PI));
 }
}
assert.ok(mismatch.plans[0].performance.some(row=>Math.abs(row.fixed.coverage-.8)>.01));
assert.throws(()=>calendarUncertainty(configured({},1.01),disrupted),RangeError);
assert.throws(()=>calendarUncertainty(configured({actualNoise:undefined}),disrupted),RangeError);
const firstSwitch=calendarUncertainty(configured({transition:{after:22,persistence:-.8}}),disrupted);
assert.deepEqual(firstSwitch.plans,calendarUncertainty(configured({actualPersistence:-.8}),disrupted).plans);

// Direct quadratic error with forecast coefficients held fixed and a
// generator whose independent growth increments switch after week 26.
const generator={...single,settings:{...single.settings,generatedShare:1,
 inputs:{...inputs,actualNoise:6,actualPersistence:0,transition:{after:26,persistence:-.6}}}};
function truthCov(a,b){
 let sum=9;
 for(const [i,w] of weeks.entries())for(const [j,v] of weeks.entries()){
   const link=i===j?1:Math.min(i,j)===0?0:(-.6)**Math.abs(i-j);
   const scale=(end,t)=>interval("Head Circumference",end-4,end).spread*Math.max(0,Math.min(4,t-end+4));
   sum+=scale(w,a)*scale(v,b)*link;
 }
 return sum;
}
function integral(z){
 const n=2000,h=z/n;
 let total=0;
 for(let i=0;i<n;i++)total+=Math.exp(-.5*((i+.5)*h)**2);
 return total*h*Math.sqrt(2/Math.PI);
}
for(const a of [22,23,24,25])for(const b of [30,31,32,33]){
 const A=covariance(a,a)+4,B=covariance(b,b)+4,C=covariance(a,b)+3.2;
 const x=covariance(a,38),y=covariance(b,38);
 const u=(B*x-C*y)/(A*B-C*C),v=(A*y-C*x)/(A*B-C*C);
 const variance=truthCov(38,38)-2*u*truthCov(a,38)-2*v*truthCov(b,38)+
   u*u*truthCov(a,a)+v*v*truthCov(b,b)+2*u*v*truthCov(a,b)+36*(u+v)**2;
 const path={scheduled:[22,30],paths:[{firstRank:1,start:0,count:1,actual:[a,b]}]};
 const result=calendarUncertainty(generator,{histories:1,plans:[{label:"Pair",access:path,rotating:path}]}).plans[0];
 const actual=result.performance[0].fixed;
 close(actual.absoluteError,Math.sqrt(variance*2/Math.PI));
 assert.ok(Math.abs(actual.coverage-integral(result.metrics[0].fixed/(2*Math.sqrt(variance))))<1e-7);
}
console.log("Matched and mismatched generator checks passed",mismatch.plans[0].performance[0]);

const {calendarReplay}=require("../src/individual_growth");
function replayTest(overrides,share,options={}){
 const scenario=configured({now:18,batch:1,noiseSeed:39713,...overrides},share);
 const roster=site({delay:2,closure:23,...options});
 const label=schedules[0].label;
 const replay=calendarReplay(scenario,roster,label);
 const expected=calendarUncertainty(scenario,roster).plans[0].performance;
 assert.equal(replay.count,10000);
 assert.equal(replay.seeds.length,5);
 for(const key of ["planned","fixed","rotating"])for(const [m,r] of replay.totals[key].entries()){
   const analytic=expected[m][key];
   assert.equal(r.inside/replay.count,r.coverage);
   assert.ok(Math.abs(r.coverage-analytic.coverage)<.025,JSON.stringify({key,m,r,analytic}));
   assert.ok(Math.abs(r.absoluteError/analytic.absoluteError-1)<.05,JSON.stringify({key,m,r,analytic}));
 }
 return replay;
}
const baseline=replayTest({},.8,{slots:100,readings:300,closure:-1});
assert.deepEqual(baseline.totals.planned,baseline.totals.fixed);
assert.deepEqual(baseline.totals.fixed,baseline.totals.rotating);
const stress={actualNoise:6,actualPersistence:-.8};
const sampled=replayTest(stress,.2);
assert.deepEqual(sampled,replayTest(stress,.2));
for(const [key,rows] of Object.entries(sampled.totals))console.log(key,rows[0]);
const without=replayTest(stress,.2,{slots:0});
assert.deepEqual(without.totals.fixed,without.totals.rotating);
assert.deepEqual(without.totals.planned,sampled.totals.planned);
assert.notDeepEqual(without.totals.fixed,sampled.totals.fixed);
replayTest({transition:{after:26,persistence:-.6},readingNoise:[2,5,3]},1,{readings:17,delay:3});
assert.throws(()=>calendarReplay(report,disrupted,"none"),RangeError);
console.log("Paired replay checks passed");

const {intervalScale}=require("../src/individual_growth");
assert.equal(intervalScale([3,1,2,4]),4);
assert.equal(intervalScale([2,2,2,2,2]),2);
assert.equal(intervalScale(Array.from({length:4000},(_,i)=>4000-i)),3201);
for(const invalid of [[],[1,2,3],[0,1,2,-1],[1,2,,4],[1,2,3,Infinity]])
 assert.throws(()=>intervalScale(invalid),RangeError);
assert.equal(sampled.calibration.rank,3201);
assert.equal(sampled.calibration.trainingCount,4000);
const streams=[...sampled.seeds,...sampled.calibration.trainingSeeds].flatMap(({seed,noiseSeed})=>{
 const growth=[seed,seed^0x74ac392f,seed^0xd1593cab];
 return [...growth,...growth.map(x=>x^0x9e3779b9),noiseSeed,noiseSeed^0xb762fc23].map(x=>x>>>0);
});
assert.equal(streams.length,56);
assert.equal(new Set(streams).size,56);
const mixedAttendance=replayTest(stress,.2,{delay:0});
assert.equal(mixedAttendance.totals.fixed[0].onTime.original.count,6875);
assert.equal(mixedAttendance.totals.rotating[0].disrupted.original.count,5000);
for(const result of [sampled,baseline,without,mixedAttendance]){
 for(const [key,rows] of Object.entries(result.totals))for(const row of rows){
   const groups=[row.onTime,row.disrupted].filter(Boolean);
   assert.equal(row.all.original.inside,row.inside);
   assert.equal(row.all.original.coverage,row.coverage);
   assert.equal(row.all.original.count,10000);
   if(key==="planned")assert.equal(row.disrupted,null);
   if(result===without&&key!=="planned")assert.equal(row.onTime,null);
   for(const type of ["original","adjusted"]){
     const all=row.all[type];
     assert.equal(groups.reduce((sum,r)=>sum+r[type].count,0),all.count);
     assert.equal(groups.reduce((sum,r)=>sum+r[type].inside,0),all.inside);
     for(const field of ["intervalScore","width","coverage"])
       close(groups.reduce((sum,r)=>sum+r[type][field]*r[type].count,0)/all.count,all[field]);
     assert.ok(all.intervalScore>=all.width);
   }
   close(row.all.adjusted.width,row.scale*row.all.original.width);
   assert.ok(Math.abs(row.all.adjusted.coverage-.8)<.04);
 }
}
assert.deepEqual(Object.values(sampled.totals).map(r=>r[0].inside),[5178,4214,4174]);
assert.ok(sampled.totals.rotating[0].all.adjusted.width>sampled.totals.rotating[0].all.original.width);
for(const [key,rows] of Object.entries(sampled.totals)){
 const r=rows[0];
 console.log("Calibration",key,r.scale,r.all.original.coverage,r.all.adjusted.coverage,r.all.original.width,r.all.adjusted.width,r.all.original.intervalScore,r.all.adjusted.intervalScore,r.onTime?.adjusted.coverage,r.disrupted?.adjusted.coverage);
}

for(const key of ["fixed","rotating"]){
 const row=mixedAttendance.totals[key][0];
 console.log("Mixed",key,row.all.adjusted.coverage,row.onTime.adjusted.coverage,row.disrupted.adjusted.coverage);
}

const transferInputs={now:18,batch:1,noiseSeed:39713,...stress};
const replayAt=noise=>calendarReplay(configured(transferInputs,.2),disrupted,schedules[0].label,noise);
for(const invalid of [0,.49,10.1,NaN,null,"3"])assert.throws(()=>replayAt(invalid),/Baseline noise/);
const identicalNoise=replayAt(6);
const lowerNoise=replayAt(1.5);
const alternative=calendarReplay(configured({...transferInputs,actualNoise:1.5},.2),disrupted,schedules[0].label);
assert.deepEqual(lowerNoise.seeds,sampled.seeds);
assert.deepEqual(lowerNoise.calibration.trainingSeeds,sampled.calibration.trainingSeeds);
for(const key of ["planned","fixed","rotating"])for(let m=0;m<3;m++){
 const original=sampled.totals[key][m],low=lowerNoise.totals[key][m],equal=identicalNoise.totals[key][m];
 assert.equal(low.absoluteError,original.absoluteError);
 assert.equal(low.scale,original.scale);
 assert.equal(low.scales.orderBaseline,alternative.totals[key][m].scale);
 assert.equal(low.scales.plannedBaseline,alternative.totals.planned[m].scale);
 assert.equal(low.scales.plannedCurrent,sampled.totals.planned[m].scale);
 for(const group of ["all","onTime","disrupted"]){
   if(!original[group]){assert.equal(low[group],null);continue;}
   assert.deepEqual(original[group].original,low[group].original);
   assert.deepEqual(original[group].adjusted,low[group].adjusted);
   assert.deepEqual(equal[group].adjusted,equal[group].orderBaseline);
   assert.deepEqual(equal[group].plannedBaseline,equal[group].plannedCurrent);
   for(const variant of Object.keys(low.scales)){
     const score=low[group][variant];
     close(score.width,low[group].original.width*low.scales[variant]);
     assert.equal(score.count,original[group].original.count);
     assert.equal(score.coverage,score.inside/score.count);
     assert.ok(score.intervalScore>=score.width);
   }
 }
}
for(const [variant,score] of Object.entries(sampled.totals.rotating[0].all))
 console.log("Transfer",variant,score.coverage,score.width,score.intervalScore);

for(const key of ["fixed","rotating"]){
 for(const r of mixedAttendance.totals[key]){
   assert.equal(r.byAttendance.onTime.count+r.byAttendance.disrupted.count,4000);
   for(const variant of ["groupCurrent","groupBaseline"]){
     const aggregate=r.all[variant];
     assert.equal(aggregate.inside,r.onTime[variant].inside+r.disrupted[variant].inside);
     for(const field of ["width","intervalScore","coverage"]){
       close(aggregate[field],(r.onTime[variant][field]*r.onTime.original.count+r.disrupted[variant][field]*r.disrupted.original.count)/10000);
     }
     for(const subset of ["onTime","disrupted"]){
       const fit=r.byAttendance[subset];
       assert.equal(fit.rank,Math.ceil(.8*(fit.count+1)));
       close(r[subset][variant].width,r[subset].original.width*fit[variant]);
     }
   }
 }
 const r=mixedAttendance.totals[key][0];
 for(const subset of ["onTime","disrupted","all"]){
   const {adjusted,groupCurrent,groupBaseline}=r[subset];
   console.log("Attendance",key,subset,adjusted.coverage,groupCurrent.coverage,groupBaseline.coverage,adjusted.width,groupCurrent.width,adjusted.intervalScore,groupCurrent.intervalScore);
 }
}
for(const key of ["planned","fixed","rotating"]){
 const only=baseline.totals[key][0];
 assert.deepEqual(only.all.groupCurrent,only.all.adjusted);
 assert.deepEqual(only.all.groupBaseline,only.all.orderBaseline);
 assert.equal(only.byAttendance.disrupted.count,0);
 assert.equal(only.byAttendance.disrupted.groupCurrent,null);
}
for(const [missed,trainingCount] of [[1,0],[8,3],[10,4]]){
 const sparse=site({intake:10000,weeks:1,slots:10000-missed,readings:30000,delay:0});
 const replay=calendarReplay(configured(transferInputs,.2),sparse,schedules[0].label);
 const r=replay.totals.fixed[0];
 assert.equal(r.disrupted.original.count,missed);
 assert.equal(r.byAttendance.disrupted.count,trainingCount);
 assert.equal(r.byAttendance.disrupted.rank,trainingCount===4?4:null);
 for(const variant of ["groupCurrent","groupBaseline"]){
   assert.equal(r.disrupted[variant]===null,trainingCount<4);
   assert.equal(r.all[variant]===null,trainingCount<4);
   assert.equal(r.onTime[variant].count,10000-missed);
 }
}
console.log("Sparse groups and attendance comparisons passed");
