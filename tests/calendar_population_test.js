"use strict";
const assert=require("node:assert/strict");
const {calendarPopulation,calendarHistories}=require("../src/calendar_histories");
const {scanCalendar}=require("../src/scan_calendar");
const {firstPlan}=require("../src/continuity");
const {measurements}=require("../src/growth");
const {jointGrowth}=require("../src/joint_growth");
const plans=[0,1].map(()=>Array.from({length:4},()=>({...firstPlan})));
const c=scanCalendar(plans,-2,50,6,0,false,null,20);
const series=measurements.map(m=>calendarHistories(c,m,42,2));
const run=(week,rho=.5)=>calendarPopulation(c,series,week*168+50,4,rho);
const early=run(10);
assert.equal(early.people.length,40);
assert.equal(early.people.filter(x=>x.status==="Before first visit").length,39);
assert.deepEqual(early.groups,[]);
const p=run(36);
console.log(p.people.filter(x=>x.status==="Projected").length,p.groups.slice(0,3));
const expected=new Map();
for(const h of p.people){
 const cutoff=p.now-h.offset*168;
 const visible=series[0].histories.find(x=>x.id===h.id).records.filter(r=>r.status==="Available"&&r.release<=cutoff);
 if(!visible.length){assert.equal(h.status,"No visible measurement");continue;}
 assert.equal(h.issued,Math.max(...visible.map(r=>r.release)));
 const trial=jointGrowth(h.inputs);
 for(const [i,row] of trial.linked.entries()){
   const week=row.week+h.offset;
   if(week*168<=p.now)continue;
   const ids=expected.get(week)??new Set();
   assert(!ids.has(h.id));ids.add(h.id);expected.set(week,ids);
   const point=h.points.find(x=>x.week===week);
   assert.equal(point.linked,trial.paths.filter(path=>path[i].every((v,j)=>v>=row.stats[j].low&&v<=row.stats[j].high)).length);
 }
}
assert.equal(p.groups.length,expected.size);
for(const g of p.groups){
 assert.equal(g.people,expected.get(g.week).size);
 assert.equal(g.paths,g.people*2000);
 for(const key of ["linked","independent"])assert.equal(g[key],p.people.reduce((s,h)=>s+(h.points?.find(x=>x.week===g.week)?.[key]??0),0));
}
assert(run(36,0).groups.every(g=>g.linked===g.independent));
const later=series[0].histories.at(-1).records.at(-1);
assert(later.release+17*168>p.now);
later.observed+=100;
assert.deepEqual(run(36),p);
const r=series.map(s=>s.histories[1].records[1]);
for(const x of r)x.release=18*168+50;
assert.equal(run(16).people[1].status,"Projected");
for(const x of r)x.release++;
assert.equal(run(16).people[1].status,"No visible measurement");
assert.throws(()=>run(200));
series[0].histories.pop();
assert.throws(()=>run(36));
