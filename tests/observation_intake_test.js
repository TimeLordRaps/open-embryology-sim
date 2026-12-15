"use strict";
const assert=require("node:assert/strict");
const {routeReports}=require("../src/observation_routing");
const {interleaveSites}=require("../src/observation_outage");
const {study}=require("../src/observation_replay");
const {plans,records}=require("../fixtures/observation_intake.json");
const rows=interleaveSites(study());
assert.equal(plans.length,72);
assert.equal(new Set(records.map(r=>[r.id,r.seed,r.name].join("/"))).size,8640);
for(const {id,policy,link,waiting,bySite,deferredSteps,peakDeferred} of plans){
 const p=routeReports(rows,[19,20],71,40,2,policy,3,link);
 const total=a=>a.reduce((x,y)=>x+y,0);
 assert.equal(total(p.arrivals.map((t,i)=>t-i-1)),waiting);
 assert.equal(total(p.admitted.map((t,i)=>t-i-1)),deferredSteps);
 assert.equal(Math.max(...p.deferred),peakDeferred);
 for(let i=0;i<rows.length;i++)assert.ok(i+1<=p.admitted[i]&&p.admitted[i]<=p.processed[i]&&p.processed[i]<=p.arrivals[i]);
 for(let t=1;t<p.backlog.length;t++){
   const before=p.processed.filter((v,i)=>v>=t&&p.admitted[i]<=t).length;
   assert.ok(before<=(link.intake??Infinity));
   const outside=p.admitted.filter((v,i)=>i<t&&v>t).length;
   assert.equal(outside,p.deferred[t]);
   if(outside)assert.equal(before,link.intake);
   assert.equal(p.backlog[t],outside+before-p.processed.filter(v=>v===t).length+p.buffered[t]);
   const oldest=p.admitted.findIndex((v,i)=>v>=t&&i<t);
   if(oldest>=0&&p.admitted.includes(t)&&(link.admission==="oldest"||link.admission==="aged"&&t-oldest-1>=12))
     assert.equal(p.admitted[oldest],t);
 }
 for(const s of bySite){
   const ids=rows.flatMap((r,i)=>r.site===s.site?[i]:[]);
   assert.equal(s.worst,Math.max(...ids.map(i=>p.arrivals[i]-i-1)));
   assert.equal(s.worstIntake,Math.max(...ids.map(i=>p.admitted[i]-i-1)));
   assert.equal(s.receivedAt120,ids.filter(i=>p.arrivals[i]<=120).length);
 }
 if(id.startsWith("neighbors/5/8/"))console.log(id,waiting,deferredSteps,bySite.map(s=>s.worst));
}
for(const invalid of [{intake:0},{intake:1.5},{admission:"invalid"}])
 assert.throws(()=>routeReports(rows,[],1,0,2,"local",0,invalid));
