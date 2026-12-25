"use strict";
const assert=require("node:assert/strict");
const {outageCalendars,outageStudy}=require("../src/visit_uncertainty");
const {jointBatch,jointCohortData}=require("../src/joint_cohort");
const {sharedRecoveryPlan}=require("../src/visit_recovery");
const {visitTrace}=require("../src/visit_access");
const inputs={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,spread:3,noise:3,
 headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8,...jointBatch(73,3)};
const weeks=[22,26,30,34,38],counts=[100,10,50,50];
const resources=counts.map((n,i)=>({site:i+1,price:i?1:3,staff:i?0:150,siteSlots:i?450:0,
 throughput:50,credits:0,networkSlots:250,grant:{credits:120,shifts:1,slots:100}}));
const hold={week:34,credits:60,shifts:0,slots:0};
const report={weeks,counts,calendar:[counts,[0,10,0,50],counts,counts],
 recovery:{site:0,reserve:50,resources,minimum:25,hold}};
const snapshot=structuredClone(report);
const {model,reading}=jointCohortData(inputs);
const visits=weeks.map((week,j)=>model.paths.map(path=>({week,sizes:path[j].map(reading)})));
const samples=model.paths.map((truth,i)=>({truth,visits:visits.map(v=>v[i])}));
const scenario={site:1,knownThrough:26,chance:25};
const run=options=>{
 const g=outageStudy(inputs,report,samples,options);
 let r;
 do{r=g.next();}while(!r.done);
 return r.value;
};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b]);
for(const site of [1,2,3,4])for(const knownThrough of [22,26,30])for(const chance of [0,1,37,50,99,100]){
 const paths=outageCalendars(report,{site,knownThrough,chance});
 close(paths.reduce((sum,p)=>sum+p.weight,0),1);
 assert.equal(new Set(paths.map(p=>p.outages.join())).size,paths.length);
 for(const [j,row] of report.calendar.entries()){
   for(let i=0;i<4;i++){
     const risk=i===site-1&&weeks[j]>knownThrough?chance/100:0;
     close(paths.reduce((sum,p)=>sum+p.weight*p.calendar[j][i],0),row[i]*(1-risk));
   }
 }
}
for(const invalid of [{site:0},{chance:101},{chance:-1},{chance:.5},{knownThrough:34},{knownThrough:38}])
 assert.throws(()=>outageCalendars(report,{...scenario,...invalid}),RangeError);
const result=run(scenario);
assert.deepEqual(run(scenario),result);
const reweighted=run({...scenario,chance:50});
assert.deepEqual(result.paths.map(({weight,...p})=>p),reweighted.paths.map(({weight,...p})=>p));
assert.equal(result.paths.length,4);
for(const rule of ["floor","hold","adaptive"]){
 const avg=result.expected[rule];
 const pending=result.paths.map(p=>p[rule].waiting);
 close(avg.waiting,(9*pending[0]+3*pending[1]+3*pending[2]+pending[3])/16);
 assert.equal(avg.maximumWaiting,Math.max(...pending));
 // Recompute one branch without sharing any cached forecasts.
 const path=result.paths[2];
 const plan=sharedRecoveryPlan(inputs.seed,{...report,calendar:path.calendar},50,resources,rule,25,rule==="floor"?null:hold);
 let error=0,inside=0;
 for(const [i,s] of samples.entries()){
   const f=visitTrace(inputs,s,plan.masks[i+1]).at(-1).forecast[0];
   const y=s.truth.at(-1)[0];
   error+=Math.abs(f.mean-y);
   inside+=Number(f.low<=y&&y<=f.high);
 }
 close(path[rule].metrics[0].error,error/2000);
 assert.equal(path[rule].metrics[0].inside,inside);
 for(const a of result.paths)for(const b of result.paths){
   const divergence=a.calendar.findIndex((row,j)=>row[0]!==b.calendar[j][0]);
   if(divergence>=0)assert.deepEqual(a[rule].weekly.slice(0,divergence),b[rule].weekly.slice(0,divergence));
 }
}
assert.deepEqual(report,snapshot);
close(Object.values(result.chanceLessWait).reduce((x,y)=>x+y,0),1);
console.log("72 calendar distributions, deterministic pairing, prefix isolation, reweighting and uncached forecasts passed");

let pairedChecks=0;
for(const site of [1,2,3,4])for(const partner of [1,2,3,4])if(site!==partner)
for(const chance of [0,1,25,70,100])for(const shared of [0,20,50,100]){
 const paths=outageCalendars(report,{site,partner,chance,shared,knownThrough:22},true);
 const p=chance/100,c=shared/100;
 for(const key of ["weight","independentWeight"]){
   const prob=fn=>paths.filter(fn).reduce((s,x)=>s+x[key],0);
   close(prob(()=>true),1);
   for(const [j,row] of report.calendar.entries()){
     const active=i=>j>0&&row[i-1]>0;
     const hit=(path,i)=>active(i)&&path.calendar[j][i-1]===0;
     for(const i of [site,partner])close(prob(path=>hit(path,i)),active(i)?p:0);
     close(prob(path=>hit(path,site)&&hit(path,partner)),active(site)&&active(partner)?
       p*p+(key==="weight"?c*p*(1-p):0):0);
   }
   close(prob(path=>path.outages.includes(30)&&path.partnerOutages.includes(34)),p*p);
 }
 pairedChecks++;
}
const pair={...scenario,partner:3,shared:50};
const mix=run(pair),independent=run({...pair,shared:0}),together=run({...pair,shared:100});
assert.deepEqual(mix.independent.expected,independent.expected);
assert.deepEqual(together.independent.expected,independent.expected);
assert.deepEqual(mix.independent.chanceLessWait,independent.chanceLessWait);
assert.equal(together.paths.filter(p=>p.weight>0).length,4);
close(together.simultaneous,1-.75**2);
for(const r of [mix,independent,together])for(const rule of ["floor","hold","adaptive"]){
 const summary=r.expected[rule];
 let below=0,at=0;
 for(const path of r.paths){
   if(path[rule].waiting<summary.percentile95)below+=path.weight;
   if(path[rule].waiting<=summary.percentile95)at+=path.weight;
   assert.deepEqual(path[rule].weekly.slice(0,2),result.paths[0][rule].weekly.slice(0,2));
 }
 assert.ok(below<.95&&at>=.95);
 assert.equal(summary.maximumWaiting,Math.max(...r.paths.filter(p=>p.weight).map(p=>p[rule].waiting)));
}
for(const invalid of [{partner:1},{partner:5},{shared:101},{shared:-1},{shared:.5},{partner:0,shared:25}])
 assert.throws(()=>outageCalendars(report,{...pair,...invalid}),RangeError);
console.log(pairedChecks,"paired calendars, marginal risks, joint probabilities, independence across weeks and backlog percentiles passed");
for(const result of [mix,independent,together])for(const rule of ["floor","hold","adaptive"]){
 for(const [model,key] of [[result,"weight"],[result.independent,"independentWeight"]]){
   const points=model.expected[rule].exceedance;
   assert.equal(points.at(-1).above,0);
   for(const [i,{count,above}] of points.entries()){
     if(i)assert.ok(count>points[i-1].count&&above<points[i-1].above);
     close(above,result.paths.reduce((s,path)=>s+(path[rule].waiting>count?path[key]:0),0));
   }
 }
}
console.log("Strict exceedance curves matched direct probability sums for both policies");

// Independent enumeration of hidden patterns, including weeks with no observable service.
let temporalCases=0;
const mixed={weeks:[16,20,24,28,32,36,40],calendar:[counts,[0,10,50,50],
  counts,[0,10,0,50],[100,10,0,50],counts]};
for(const partner of [0,3])for(const shared of partner?[0,40,100]:[0])
for(const chance of [0,1,25,80,100])for(const persistence of [0,1,50,99,100]){
 const options={site:1,partner,knownThrough:16,chance,shared,persistence};
 const paths=outageCalendars(mixed,options);
 const p=chance/100,s=shared/100,r=persistence/100;
 const both=p*p*(1-s)+p*s;
 const fresh=partner?[1-2*p+both,p-both,p-both,both]:[1-p,p];
 const observed=new Map();
 function visit(j,previous,weight,history){
   if(j===mixed.calendar.length){
     observed.set(history,(observed.get(history)||0)+weight);
     return;
   }
   const row=mixed.calendar[j];
   for(let k=0;k<fresh.length;k++){
     const probability=j===1?fresh[k]:(1-r)*fresh[k]+(previous===k?r:0);
     if(probability<=0)continue;
     const state=((k&1)&&row[0]?1:0)+((k&2)&&row[2]?2:0);
     visit(j+1,k,weight*probability,history+state);
   }
 }
 visit(1,null,1,"");
 close(paths.reduce((sum,x)=>sum+x.weight,0),1);
 const histories=new Set();
 for(const path of paths){
   const key=mixed.weeks.slice(1,-1).map(w=>Number(path.outages.includes(w))+2*Number(!!path.partnerOutages?.includes(w))).join("");
   assert.ok(!histories.has(key));
   histories.add(key);
   close(path.weight,observed.get(key)||0);
   observed.delete(key);
 }
 for(const mass of observed.values())close(mass,0);
 // Only scheduled visits can exhibit an outage. Marginal probabilities stay fixed.
 for(let j=1;j<mixed.calendar.length;j++)for(const target of partner?[1,3]:[1]){
   const expected=mixed.calendar[j][target-1]*(1-p);
   close(paths.reduce((sum,x)=>sum+x.weight*x.calendar[j][target-1],0),expected);
 }
 temporalCases++;
}
const persistent=run({...pair,persistence:75});
assert.deepEqual(persistent.fresh.expected,mix.expected);
assert.deepEqual(persistent.independent,mix.independent);
close(persistent.consecutive,.75*(.5-.15625)+.25*mix.consecutive);
const constant=run({...pair,persistence:100});
assert.equal(constant.paths.filter(x=>x.weight>0).length,4);
close(constant.consecutive,.5-.15625);
const singlePersistent=run({...scenario,persistence:75});
close(singlePersistent.consecutive,.25*(.75+.25*.25));
assert.deepEqual(singlePersistent.fresh.expected,result.expected);
for(const persistence of [-1,.5,101,NaN])assert.throws(()=>outageCalendars(report,{...pair,persistence}),RangeError);
console.log(temporalCases,"persistent distributions matched hidden-state enumeration, closure masking and marginal checks");
