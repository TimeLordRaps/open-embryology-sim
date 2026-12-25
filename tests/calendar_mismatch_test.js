"use strict";
const assert=require("node:assert/strict");
const {calendarHistories,scoreRevisions}=require("../src/calendar_histories");
const {measurements}=require("../src/growth");
const {firstPlan}=require("../src/continuity");
const {scanCalendar}=require("../src/scan_calendar");
const c=scanCalendar([0,1].map(()=>Array(4).fill(firstPlan)),-2,50,6,0,false,null,20);
const draw=(generator,noise,metric=measurements[0],seed=42,spread=2)=>calendarHistories(c,metric,seed,spread,generator,noise);
const readings=h=>h.histories.flatMap(p=>p.records.map(r=>[r.release,r.status,r.observed]));
const clean=draw("logistic",0);
assert.deepEqual(readings(clean),readings(draw("logistic",0,measurements[0],42,9)));
const velocity=require("../src/velocity"),original=velocity.advanceScan;
try{
 velocity.advanceScan=()=>{throw Error("Generator used forecast increments");};
 assert.deepEqual(draw("logistic",0),clean);
 assert.throws(()=>draw("increments",0),/forecast increments/);
}finally{velocity.advanceScan=original;}
assert.throws(()=>draw("bad",2));
assert.throws(()=>draw("logistic",NaN));
for(const m of measurements){
 const [a,b,d,e]=[draw("increments",0,m),draw("increments",5,m),draw("logistic",0,m),draw("logistic",5,m)].map(readings);
 for(let i=0;i<a.length;i++){
   assert.deepEqual(a[i].slice(0,2),e[i].slice(0,2));
   assert(Math.abs((a[i][2]-b[i][2])-(d[i][2]-e[i][2]))<1e-10);
 }
 for(const generator of ["increments","logistic"])for(const noise of [2,5,10]){
   let earlier=0,later=0,improved=0;
   for(let seed=0;seed<50;seed++){
     const s=draw(generator,noise,m,seed);
     const x=scoreRevisions(c,[s],s.until,[])[0].scheduled;
     assert.equal(x.n,20);
     assert(x.rows.every(r=>r.week===32&&r.id.startsWith("Clover/")));
     earlier+=x.before;later+=x.after;
     if(x.after<x.before)improved++;
   }
   console.log(m,generator,noise,(earlier/50).toFixed(3),(later/50).toFixed(3),improved);
 }
}
