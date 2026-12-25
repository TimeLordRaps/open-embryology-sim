"use strict";
const assert=require("node:assert/strict");
const {calendarPopulation,calendarHistories,populationRevisions}=require("../src/calendar_histories");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const {measurements}=require("../src/growth");
const plans=[0,1].map(()=>Array.from({length:4},()=>({...firstPlan})));
const c=scanCalendar(plans,-2,50,6,0,false,null,20);
const series=measurements.map(m=>calendarHistories(c,m,42,2));
const run=()=>populationRevisions(c,series,36*168+50,4,.5);
const {reviews}=run();
assert.equal(reviews.length,26);
let total=0;
for(const r of reviews){
 const n=r.changes.length;
 assert.equal(total,r.elapsed+r.removed+r.retained+n);
 total=r.added+r.retained+n;
 if(!n)assert.equal(r.meanAbsolute,null);
 else for(let i=0;i<3;i++)
   assert.equal(r.meanAbsolute[i],r.changes.reduce((s,x)=>s+Math.abs(x.delta[i]),0)/n);
}
const snapshot=t=>calendarPopulation(c,series,t,4,.5);
const last=reviews.at(-1),prior=snapshot(last.from),current=snapshot(last.to);
assert.equal(current.groups.reduce((s,g)=>s+g.people,0),total);
const points=p=>new Map(p.people.flatMap(h=>(h.points??[]).map(x=>[h.id+"/"+x.week,{...x,issued:h.issued}])));
const a=points(prior),b=points(current);
assert.equal(last.added,[...b.keys()].filter(k=>!a.has(k)).length);
assert.equal(last.removed,[...a.keys()].filter(k=>!b.has(k)&&a.get(k).week*168>current.now).length);
assert.equal(last.changes.length,[...b.keys()].filter(k=>a.has(k)&&a.get(k).issued!==b.get(k).issued).length);
assert(last.changes.length>0);
for(const change of last.changes){
 const key=change.id+"/"+change.week;
 assert.deepEqual(change.delta,b.get(key).centers.map((v,i)=>v-a.get(key).centers[i]));
 assert(change.to>change.from);
}
console.log(last);
series[0].histories.at(-1).records.at(-1).observed+=500;
assert.deepEqual(run().reviews,reviews);
assert.throws(()=>populationRevisions(c,series,1,4,.5));
const {scoreRevisions}=require("../src/calendar_histories");
const final=c.rows.at(-1).now;
const scoresBySeed=seed=>scoreRevisions(c,measurements.map(m=>calendarHistories(c,m,seed,2)),final,[]);
const results=Array.from({length:50},(_,i)=>scoresBySeed(i));
for(const [i,metric] of measurements.entries()){
 const samples=results.map(r=>r[i].scheduled);
 for(const s of samples){
   assert.equal(s.n,20);
   assert.equal(s.better+s.worse+s.tied,s.n);
   assert.equal(new Set(s.rows.map(r=>r.id)).size,20);
   assert(s.rows.every(r=>r.week===32&&r.id.startsWith("Clover/")));
 }
 const mean=k=>samples.reduce((a,x)=>a+x[k],0)/samples.length;
 console.log(metric,mean("before"),mean("after"),samples.filter(x=>x.after<x.before).length);
}
const example=series[0].histories[1];
const target=example.records[3];
const cutoff=target.release-2*168;
const change={id:example.id,week:30,from:example.records[1].release,to:example.records[2].release,
 before:[target.observed+3],after:[target.observed-1]};
const audit=t=>scoreRevisions(c,[series[0]],t,[{changes:[change]}])[0];
assert.equal(audit(cutoff-1).grid.unreleased,1);
assert.equal(audit(cutoff-1).scheduled.n,0);
const observed=audit(cutoff);
assert.equal(observed.grid.better,1);
assert.equal(observed.grid.before,3);
assert.equal(observed.grid.after,1);
assert.equal(observed.scheduled.n,1);
assert.equal(observed.scheduled.rows[0].after,target.check.estimate.combined.mean);
target.observed+=9;
assert.deepEqual(audit(cutoff).scheduled.rows[0].forecasts,observed.scheduled.rows[0].forecasts);
assert.equal(audit(cutoff).grid.worse,1);
example.records[2].release=target.week*168;
assert.equal(audit(cutoff).scheduled.n,0);
change.to=target.week*168;
assert.throws(()=>audit(cutoff));
