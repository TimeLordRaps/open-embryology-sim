"use strict";
const assert=require("node:assert/strict");
const {calendarHistories,calendarFutures}=require("../src/calendar_histories");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const {scenarios}=require("../src/velocity");
const plans=[0,1].map(()=>Array.from({length:4},()=>({...firstPlan})));
const c=scanCalendar(plans,0,50,6,0,false,null,20);
const data=calendarHistories(c,"Head Circumference",42,2);
const full=calendarFutures(data,4);
assert.equal(full.people.length,40);
const all=full.people.flatMap(p=>p.updates);
assert.equal(all.length,100);
assert.equal(new Set(all.map(x=>x.seed)).size,100);
console.log(all.length,all.filter(x=>x.points.length).length,all.reduce((n,x)=>n+x.inside,0));
const person=data.histories[1];
const run=(step=4)=>calendarFutures({...data,histories:[person]},step).people[0].updates;
for(const step of [4,5,6])for(const u of run(step)){
 const columns=[];
 scenarios(data.metric,[{week:u.anchor,observed:u.mean}],step,u.seed,0,u.spread,null,
   (w,values)=>{if(w*168>u.issued)columns.push(values);});
 const paths=Array.from({length:2000},(_,i)=>columns.map(a=>a[i]));
 assert.deepEqual(u.samples,paths.slice(0,12));
 assert.equal(u.inside,paths.filter(a=>a.every((v,j)=>v>=u.points[j].low&&v<=u.points[j].high)).length);
}
const original=run();
assert.equal(original[0].revision,null);
assert.deepEqual(original[1].revision.targets,[]);
assert.deepEqual(original[2].revision.targets.map(t=>t.week),[36,40]);
console.log(original[2].revision);
for(const step of [4,5,6]){
 const updates=run(step);
 for(const [i,u] of updates.entries()){
   if(!i)continue;
   const prior=updates[i-1];
   assert.equal(u.revision.previousIssue,prior.issued);
   assert.deepEqual(u.revision.readings,person.records.filter(r=>r.release===u.issued&&r.status==="Available").map(({week,observed})=>({week,observed})));
   assert.deepEqual(u.revision.targets.map(t=>t.week),prior.points.filter(p=>u.points.some(q=>q.week===p.week)).map(p=>p.week));
   for(const t of u.revision.targets){
     const a=prior.points.find(p=>p.week===t.week),b=u.points.find(p=>p.week===t.week);
     assert(t.week*168>u.issued);
     assert.deepEqual([t.previous,t.current,t.change,t.previousWidth,t.currentWidth],[a.center,b.center,b.center-a.center,a.high-a.low,b.high-b.low]);
   }
 }
}
person.records[3].observed+=10;
assert.deepEqual(run().slice(0,2),original.slice(0,2));
assert.notDeepEqual(run()[2],original[2]);
person.records[1].release=28*168;
const late=run();
assert.deepEqual(late[0].inputs,[24]);
assert.deepEqual(late[1].inputs,[18,24]);
assert.deepEqual(late[1].revision.readings.map(r=>r.week),[18]);
assert.deepEqual(late[1].revision.targets.map(t=>t.week),[32,36,40]);
person.records[1].release=person.records[3].release;
assert.deepEqual(run()[1].revision.readings.map(r=>r.week),[18,32]);
assert.equal(late[1].points[0].week,32);
person.records[1].release=person.records[2].release;
assert.equal(run().length,2);
person.records.forEach(r=>r.release=40*168);
assert.equal(run()[0].inside,null);
assert.deepEqual(run()[0].points,[]);
person.records.forEach(r=>r.status="Pending");
assert.deepEqual(run(),[]);
assert.throws(()=>run(3));
const {jointCalendarIssue}=require("../src/calendar_histories");
const {measurements}=require("../src/growth");
const {jointGrowth}=require("../src/joint_growth");
const series=measurements.map(m=>calendarHistories(c,m,42,2));
const issuance=full.people[1].updates[0];
const runJoint=rho=>jointCalendarIssue(series,"Clover/1",issuance.issued,4,rho);
const zero=runJoint(0);
assert.deepEqual(zero.linked,zero.independent);
const linked=runJoint(.5);
assert(Math.abs(linked.abdomenFemur-.5)<1e-12);
assert.deepEqual(linked.independent,zero.independent);
assert.deepEqual(linked.linked.map(x=>x.stats[0]),issuance.points);
assert.deepEqual(linked.samples.map(p=>p.map(x=>x[0])),issuance.samples);
const paths=jointGrowth(linked.inputs).paths;
linked.linked.forEach((r,i)=>{
 assert.equal(r.inside,paths.filter(p=>p[i].every((v,j)=>v>=r.stats[j].low&&v<=r.stats[j].high)).length);
});
console.log(linked.linked.map((x,i)=>[x.week,linked.independent[i].inside,x.inside]));
series[2].histories[1].records.at(-1).observed+=10;
assert.deepEqual(runJoint(.5),linked);
series[2].histories[1].records[1].release++;
assert.equal(runJoint(.5),null);
assert.throws(()=>runJoint(-1));
assert.throws(()=>jointGrowth({...linked.inputs,spread:[1,2]}));
assert.throws(()=>jointGrowth({...linked.inputs,spread:[1,2,NaN]}));
{
 const {scoreLogisticRevisions}=require("../src/calendar_histories");
 assert.equal(scoreLogisticRevisions(data,full),null);
 for(const metric of require("../src/growth").measurements){
   const synthetic=calendarHistories(c,metric,42,2,"logistic",5);
   const forecasts=calendarFutures(synthetic,4);
   const snapshot=JSON.stringify(forecasts);
   const scores=scoreLogisticRevisions(synthetic,forecasts);
   assert.equal(JSON.stringify(forecasts),snapshot);
   const visits=c.visits.filter(v=>v.week===32).flatMap(v=>[36,40].map(week=>({...v,week,start:week,release:week*168})));
   const direct=calendarHistories({weeks:[36,40],visits,rows:[{now:41*168}],maxHours:0,hold:0},metric,42,2,"logistic",0);
   assert(scores.rows.length>0);
   for(const row of scores.rows){
     const size=direct.histories.find(h=>h.id===row.id).records.find(r=>r.week===row.week).observed;
     assert.equal(row.size,size);
     const updates=forecasts.people.find(x=>x.id===row.id).updates;
     const k=updates.findIndex(u=>u.issued===row.issued);
     const points=[updates[k-1],updates[k]].map(u=>u.points.find(p=>p.week===row.week));
     assert.deepEqual([row.before,row.after],points.map(p=>Math.abs(p.center-size)));
     assert.equal(row.narrower,points[1].high-points[1].low<points[0].high-points[0].low);
   }
   assert.equal(scores.narrower,scores.rows.filter(x=>x.narrower).length);
   assert.equal(scores.farther,scores.rows.filter(x=>x.narrower&&x.before<x.after).length);
   assert.equal(scores.closer,scores.rows.filter(x=>x.narrower&&x.before>x.after).length);
   console.log(metric,scores.rows.length,scores.narrower,scores.closer,scores.farther);
 }
}
{
 const {logisticCoverage}=require("../src/calendar_histories");
 assert.equal(logisticCoverage(data,4),null);
 const empty=logisticCoverage({...data,generator:"logistic",histories:[]},4);
 assert(empty.rows.every(r=>r.count===0&&r.meanWidth===null));
 for(const metric of require("../src/growth").measurements){
   const sample=calendarHistories(c,metric,42,2,"logistic",5);
   const snapshot=JSON.stringify(sample);
   const report=logisticCoverage(sample,4);
   assert.equal(JSON.stringify(sample),snapshot);
   assert.equal(report.rows.length,12);
   for(const spread of [0,2,5,10]){
     const [total,near,far]=report.rows.filter(r=>r.spread===spread);
     for(const k of ["count","inside","below","above"])assert.equal(total[k],near[k]+far[k]);
     const rerun=calendarFutures(calendarHistories(c,metric,42,spread,"logistic",5),4);
     const points=rerun.people.flatMap(p=>p.updates.flatMap(u=>u.points.map(x=>({...x,id:p.id,issued:u.issued}))));
     assert.equal(total.count,points.length);
     assert.equal(total.count,report.targets.length);
     const pairs=points.map((p,i)=>{
       const t=report.targets[i];
       assert.deepEqual([p.id,p.issued,p.week,p.week*168-p.issued],[t.id,t.issued,t.week,t.hours]);
       return {...p,...t};
     });
     for(const [r,items] of [[total,pairs],[near,pairs.filter(t=>t.hours<=1344)],[far,pairs.filter(t=>t.hours>1344)]]){
       assert.equal(r.inside,items.filter(t=>t.low<=t.size&&t.size<=t.high).length);
       assert.equal(r.below,items.filter(t=>t.low>t.size).length);
       assert.equal(r.above,items.filter(t=>t.high<t.size).length);
       assert.equal(r.meanWidth,items.reduce((s,t)=>s+(t.high-t.low),0)/items.length);
     }
     console.log(metric,spread,total.inside,total.count,near.inside,near.count,far.inside,far.count);
   }
 }
}
