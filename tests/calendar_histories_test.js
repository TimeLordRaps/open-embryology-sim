"use strict";
const assert=require("node:assert/strict");
const {scanCalendar}=require("../src/scan_calendar");
const {calendarHistories}=require("../src/calendar_histories");
const {firstPlan}=require("../src/continuity");
const {measurements}=require("../src/growth");
const plans=[0,1].map(()=>Array.from({length:4},()=>({...firstPlan})));
const calendar=n=>scanCalendar(plans,-2,50,6,0,false,null,n);
for(const metric of measurements){
 const run=(c,seed=42)=>calendarHistories(c,metric,seed,2).histories;
 const c=calendar(20),rows=run(c);
 assert.deepEqual(rows,run(c));
 assert.deepEqual(rows.slice(0,2),run(calendar(1)));
 assert.equal(new Set(rows.map(h=>h.records[1].observed)).size,40);
 assert.notEqual(rows[0].records[1].observed,run(c,43)[0].records[1].observed);
 const checks=rows.flatMap(h=>h.records).filter(r=>r.check.status==="Scored");
 console.log(metric,checks.length,checks.filter(r=>r.check.combined.inside).length);
 assert.equal(checks.length,60);
 for(const h of rows)for(const r of h.records){
   if(!r.check.estimate)continue;
   for(const w of r.check.estimate.inputs){
     const earlier=h.records.find(x=>x.week===w);
     assert(earlier.release<168*r.week&&w<r.week&&earlier.status==="Available");
   }
 }
 const single=scanCalendar(plans,0,50,0,0,false);
 const before=run(single)[1].records;
 single.visits[5].release=24*168;
 const at=run(single)[1].records;
 assert.equal(at[2].check.estimate,undefined);
 assert.deepEqual(at[3].check.estimate.inputs,[18,24]);
 single.visits[5].release--;
 assert.deepEqual(run(single)[1].records[2].check,before[2].check);
 single.visits[7].release=single.rows.at(-1).now+1;
 const hidden=run(single)[1].records;
 assert.equal(hidden[3].observed,null);
 assert.deepEqual(hidden[3].check.estimate,before[3].check.estimate);
 assert.equal(hidden[3].check.status,"Reading unavailable");
}
assert.throws(()=>calendarHistories(calendar(1),measurements[0],NaN,2));

const aligned=measurements.map(m=>calendarHistories(calendar(1),m,42,0).histories[1].records[1]);
assert.equal(new Set(aligned.map(r=>r.release)).size,1);
const baselines=[149,125,26];
const standardized=aligned.map((r,i)=>(r.observed/baselines[i]-1)/.03);
assert.equal(new Set(standardized.map(x=>x.toFixed(8))).size,3);
