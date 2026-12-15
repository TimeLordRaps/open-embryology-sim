"use strict";
const assert=require("node:assert/strict");
const {study}=require("../src/observation_replay");
const {interleaveSites,outageSchedule}=require("../src/observation_outage");
const {plans,records,start,duration,size,seeds}=require("../fixtures/observation_outage.json");
const cases=study(),rows=interleaveSites(cases);
assert.equal(rows.length,size);
assert.deepEqual(rows.slice(0,4).map(x=>x.site),[19,20,21,22]);
for(const site of [19,20,21,22])assert.deepEqual(rows.filter(x=>x.site===site),cases.filter(x=>x.site===site));
assert.throws(()=>outageSchedule(rows,[23],1,10,1));
assert.throws(()=>outageSchedule(rows,[19],1,10,0));
for(const {sites,capacity,...expected} of plans){
 const {arrivals,backlog,...stats}=outageSchedule(rows,sites,start,duration,capacity);
 assert.deepEqual(stats,expected);
 assert.equal(arrivals.reduce((n,t,i)=>n+t-i-1,0),stats.reportSteps);
 let last=0;
 for(const [i,t] of arrivals.entries()){
   if(!sites.includes(rows[i].site)){assert.equal(t,i+1);continue;}
   assert.ok(t>=i+1&&t>=last&&(t<start||t>=start+duration));
   last=t;
 }
 for(let t=1;t<backlog.length;t++){
   assert.equal(backlog[t],Math.min(t,size)-arrivals.filter(x=>x<=t).length);
   assert.ok(arrivals.filter((x,i)=>x===t&&sites.includes(rows[i].site)).length<=capacity);
 }
 assert.equal(backlog.at(-1),0);
}
assert.deepEqual(outageSchedule(rows,[19,20,21,22],211,80,1).arrivals.at(-1),291);
assert.equal(records.length,6000);
assert.equal(new Set(records.map(r=>[r.seed,r.mode,r.name,r.sites.length,r.capacity].join("/"))).size,6000);
for(const r of records)assert.equal(r.received,size);
for(const plan of plans){
 const group=records.filter(r=>r.sites.length===plan.sites.length&&r.capacity===plan.capacity&&r.mode==="same"&&r.name==="positive");
 assert.equal(group.length,seeds.length);
 const d=group.filter(r=>r.status==="detected").map(r=>r.elapsed).sort((a,b)=>a-b);
 console.log(plan.sites.length,plan.capacity,plan.cleared,plan.reportSteps,d.length,(d[Math.floor(d.length/2)]+d[Math.floor((d.length-1)/2)])/2);
}
