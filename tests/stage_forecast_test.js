"use strict";
const assert=require("node:assert/strict"),{stageForecast}=require("../src/stage_forecast");
const row=(s,id,y)=>[s,id,0,[[y===null?"missing":"matched",y]]];
const data=Array.from({length:10},(_,k)=>row(7+k,String(k),k/16));
const run=rows=>stageForecast(rows,0);
const fit=run(data);
assert.equal(fit.tests.length,7);
assert.equal(fit.trend,0);
assert.equal(fit.baseline,1/16);
assert.equal(fit.measured,3);
assert.equal(fit.covered,3);
assert.equal(fit.width,0);
assert.deepEqual(run([...data].reverse()),fit);
const changed=run([...data,row(14,"other",1)]);
assert.deepEqual(changed.tests.slice(0,4),fit.tests.slice(0,4));
for(const key of ["baseline","trend","interval"])assert.deepEqual(changed.tests[4][key],fit.tests[4][key]);
assert.equal(changed.tests[4].covered,false);
assert.equal(changed.tests[4].trendError,9/32);
const gap=run(data.map(r=>r[0]===11?row(11,"gap",null):r));
assert.deepEqual(gap.tests.map(t=>t.stage),[10,15,16]);
assert.equal(gap.measured,0);
assert.equal(run([]).trend,null);
assert.equal(run([0,0,1,0].map((y,k)=>row(k+7,String(k),y))).tests[0].trend,1);
assert.throws(()=>run([...data,data[0]]));
assert.throws(()=>run([row(7,"bad",Infinity)]));
console.log("PASS stage isolation, zero error, bounded trend, gaps, invalid records");

const predict=(series,method)=>stageForecast(series.map((y,k)=>row(k+7,String(k),y)),0,false,method);
for(const method of ["limited","logistic"]){
 const series=[.1,.14,.21,.17,.31,.06,.07,.11,.13];
 const before=predict(series,method),after=predict([...series.slice(0,7),.99,.98],method);
 assert.deepEqual(before.tests.slice(0,4),after.tests.slice(0,4));
 for(const key of ["trend","interval","fallback"])
   assert.deepEqual(before.tests[4][key],after.tests[4][key]);
 assert.deepEqual(before.tests.map(t=>t.stage),predict(series,"linear").tests.map(t=>t.stage));
}
assert.equal(predict([.1,.4,.2,.5],"limited").tests[0].trend,.2);
assert.equal(predict([.75,.5,.375,0],"limited").tests[0].trend,.25);
assert.equal(predict([.5,.75,.875,1],"limited").tests[0].trend,1);
for(const endpoint of [0,1]){
 const test=predict([endpoint,.3,.4,.5],"logistic").tests[0];
 assert(test.fallback);
 assert.equal(test.trend,test.baseline);
}
const exact=predict([.2,1/3,.5,2/3],"logistic").tests[0];
assert(!exact.fallback&&Math.abs(exact.trend-2/3)<1e-14);
assert.throws(()=>predict([.1,.2,.3,.4],"unknown"));
console.log("PASS nonlinear isolation, matching stages, limited slope, logistic endpoints and known curve");

const adaptive=series=>predict(series,"adaptive");
const ramp=data.map(r=>r[3][0][1]);
const policy=adaptive(ramp);
assert.deepEqual(policy.tests.slice(0,4).map(t=>t.selected),["baseline","baseline","baseline","limited"]);
assert.equal(policy.comparison.count,4);
assert.equal(policy.comparison.trend,0);
assert.equal(policy.comparison.baseline,1/16);
const modified=adaptive([...ramp.slice(0,7),1,0,1]);
for(const key of ["trend","interval","selected","prior"])
 assert.deepEqual(modified.tests[4][key],policy.tests[4][key]);
const restart=adaptive([...ramp.slice(0,7),null,...ramp.slice(0,5)]);
assert.equal(restart.tests.at(-1).selected,"baseline");
assert.equal(restart.tests.at(-1).prior,1);
assert.equal(restart.tests.at(-1).interval,null);
assert(adaptive(ramp.map(()=>.5)).tests.every(t=>t.selected==="baseline"));
console.log("PASS adaptive warm-up, stable ties, withheld perturbation, gap reset and eligible errors");

// External targets are available even if no atlas specimen at target exists.
for(const method of ["baseline","limited","linear","logistic","adaptive"]){
 const earlier=data.filter(r=>r[0]<14);
 const result=stageForecast(earlier,0,false,method,14);
 const replay=stageForecast(data,0,false,method).tests.find(t=>t.stage===14);
 for(const key of Object.keys(result))assert.deepEqual(result[key],replay[key]);
 assert.deepEqual(result,stageForecast([...earlier,row(14,"unread",NaN),row(15,"later",1)],0,false,method,14));
 assert.equal(stageForecast(earlier,0,true,method,14),null);
 const pairs=earlier.flatMap(r=>[r,row(r[0],"b"+r[1],r[3][0][1])]);
 assert.deepEqual(result,stageForecast(pairs,0,true,method,14));
 assert.equal(stageForecast(pairs.filter(r=>r[0]!==12),0,true,method,14),null);
}
for(const stage of [9,14.5,24,NaN])assert.throws(()=>stageForecast(data,0,false,"linear",stage));
console.log("PASS external targets, future exclusion, training gaps, complete pairs and stage bounds");

const {matchedHorizons}=require("../src/stage_forecast");
const long=Array.from({length:17},(_,i)=>row(7+i,String(i),(.11+i*.019+(i%3)*.007)));
for(const method of ["baseline","limited","linear","logistic","adaptive"]){
 const runs=matchedHorizons(long,0,false,method);
 for(const {horizon:h,tests} of runs){
   assert.deepEqual(tests.map(t=>t.stage),Array.from({length:12},(_,i)=>12+i));
   for(const t of tests){
     const cutoff=t.stage-h;
     const earlier=long.filter(r=>r[0]<=cutoff);
     const modified=long.map(r=>r[0]>cutoff?row(r[0],r[1],.99):r);
     const direct=stageForecast(earlier,0,false,method,t.stage,h);
     assert.deepEqual(direct,stageForecast(modified,0,false,method,t.stage,h));
     const replay=stageForecast(modified,0,false,method,null,h).tests.find(x=>x.stage===t.stage);
     for(const key of Object.keys(direct)){
       assert.deepEqual(t[key],direct[key]);
       assert.deepEqual(t[key],replay[key]);
     }
   }
 }
}
for(const h of [0,1.5,4])assert.throws(()=>stageForecast(long,0,false,"linear",null,h));
assert(matchedHorizons(long.slice(0,5),0,false,"linear").every(r=>r.trend===null));
console.log("PASS all horizons, withheld intervening stages, delayed updates, matching targets, invalid horizons");

// Rapid extrapolation in either direction, and equality at the warning boundary.
const rapid=[.001,.01,.1,.2,.3,.4].map((x,i)=>row(7+i,String(i),x));
for(const direction of [1,-1]){
 const sequence=rapid.map(([s,id,,f])=>row(s,id,direction===1?f[0][1]:1-f[0][1]));
 const prediction=stageForecast(sequence,0,false,"logistic",12,3);
 assert(prediction.flagged);
 assert(Math.abs(prediction.maxStep-.09)<1e-14);
 const replay=matchedHorizons(sequence,0,false,"logistic")[2];
 assert.equal(replay.audit.warnings,1);
 assert.equal(replay.audit.worse,1);
 assert.equal(replay.audit.fallbackError,replay.baseline);
 assert.notEqual(replay.trend,replay.audit.fallbackError);
}
assert(matchedHorizons(data,0,false,"linear").every(r=>r.audit.warnings===0));
assert(matchedHorizons(data.slice(0,4),0,false,"linear").every(r=>r.audit.fallbackError===null));
console.log("PASS extrapolation warnings, sign symmetry, threshold equality and retained original scores");
