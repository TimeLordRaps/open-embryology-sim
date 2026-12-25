"use strict";
const assert=require("node:assert/strict");
const {forecastCohort,earlyScanMonitor,siteSummary,poolSites}=require("../src/cohort");
const metric="Head Circumference";
const options={metric,count:2048,seed:42,assumed:5,actual:8,persistence:0.7,late:false};
function same(a,b){
 for(const key of ["noise","growth"]){
   for(const field of ["trainingCount","currentCount","status"])assert.equal(a[key][field],b[key][field]);
   for(const field of ["training","current","standardError","distance"])
     if(a[key][field]!=null)assert.ok(Math.abs(a[key][field]-b[key][field])<1e-9);
 }
}
for(const late of [false,true])for(const changedSites of [0,13]){
 const r=forecastCohort({...options,count:2033,trainingCount:712,siteCount:13,changedSites,late});
 const n=r.network;
 same(n.pooled,changedSites?r.experiment.monitor:r.matched.monitor);
 same(n.pooled,poolSites(JSON.parse(JSON.stringify(n.packets)).reverse()));
 if(late)assert.equal(n.pooled.growth.status,"Unknown");
}
function scans(i,late){
 return [18,24,28,32].map(week=>({week,status:"Available",release:late&&week===28?32*168:week*168+1,
   get observed(){
     if(week===32||late&&week===28)throw Error("Late scan");
     return 6*week+(week===24?i:i%4);
   }}));
}
const historic=Array.from({length:41},(_,i)=>scans(i,false));
const recent=Array.from({length:65},(_,i)=>scans(i+8,i<8));
const a=siteSummary(1,metric,historic.slice(0,2),recent.slice(0,8));
const b=siteSummary(2,metric,historic.slice(2),recent.slice(8));
assert.equal(poolSites([a]).growth.status,"Unknown");
same(poolSites([a,b]),earlyScanMonitor(metric,historic,recent));
assert.throws(()=>poolSites([a,a]),RangeError);
assert.throws(()=>poolSites([a,{...b,metric:"Femur Length"}]),RangeError);
const bad=structuredClone(b);
bad.current.noise.scatter=-1;
assert.throws(()=>poolSites([bad]),RangeError);
assert.throws(()=>forecastCohort({...options,siteCount:4,changedSites:5}),RangeError);
console.log("Unequal site sizes, missing readings, pooled parity and invalid summary checks passed");
if(process.argv.includes("--repeat")){
 for(const changedSites of [0,1,16]){
   const totals={};
   for(let seed=100;seed<116;seed++){
     const {local,pooled}=forecastCohort({...options,seed,changedSites}).network;
     for(const key of ["noise","growth"]){
       const t=totals[key]??={pooled:0,local:0,first:0,firstOnly:0};
       const flags=local.map(p=>p[key].status==="Flagged");
       const flagged=pooled[key].status==="Flagged";
       t.pooled+=Number(flagged);t.local+=flags.filter(Boolean).length;
       t.first+=Number(flags[0]);t.firstOnly+=Number(flags[0]&&!flagged);
     }
   }
   console.log(changedSites,totals);
 }
}
