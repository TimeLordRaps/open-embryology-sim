"use strict";
const assert=require("node:assert/strict");
const {routeReports}=require("../src/observation_routing");
const {interleaveSites}=require("../src/observation_outage");
const {study}=require("../src/observation_replay");
const {plans,records}=require("../fixtures/observation_reservation.json");
const previous=require("../fixtures/observation_intake.json").plans;
const rows=interleaveSites(study());
assert.equal(plans.length,60);
assert.equal(new Set(records.map(r=>[r.id,r.seed,r.name].join("/"))).size,7200);
for(const {id,policy,link,waiting,bySite,unused} of plans){
 const {intake,reserve,lend}=link;
 const p=routeReports(rows,[19,20],71,40,2,policy,3,link);
 assert.equal(p.arrivals.reduce((s,t,i)=>s+t-i-1,0),waiting);
 assert.equal(p.withheld.reduce((s,t)=>s+t,0),unused);
 if(lend||!reserve)assert.equal(unused,0);
 if(!reserve){
   const old=previous.find(r=>r.id===[policy,link.period,intake,"oldest"].join("/"));
   assert.equal(old.waiting,waiting);
   assert.deepEqual(old.bySite,bySite);
 }
 for(let t=1;t<p.backlog.length;t++){
   const occ=[0,0,0,0],pending=[];
   rows.forEach((r,i)=>{
     if(p.admitted[i]<=t&&p.processed[i]>=t)occ[r.site-19]++;
     if(i<t&&p.admitted[i]>t)pending.push(r.site-19);
   });
   const depth=occ.reduce((s,v)=>s+v,0);
   assert.ok(depth<=intake);
   const protectedEmpty=occ.reduce((s,v)=>s+Math.max(0,reserve-v),0);
   if(!lend)assert.ok(depth+protectedEmpty<=intake);
   if(pending.length){
     assert.equal(intake-depth,lend?0:protectedEmpty);
     if(!lend)assert.ok(pending.every(site=>occ[site]>=reserve));
   }
   assert.equal(p.withheld[t],pending.length?intake-depth:0);
   assert.equal(p.backlog[t],Math.min(rows.length,t)-p.arrivals.filter(v=>v<=t).length);
 }
 for(const s of bySite){
   const times=p.arrivals.flatMap((t,i)=>rows[i].site===s.site?[t-i-1]:[]);
   assert.equal(Math.max(...times),s.worst);
   assert.equal(p.arrivals.filter((t,i)=>rows[i].site===s.site&&t<=120).length,s.receivedAt120);
 }
}
for(const bad of [{reserve:1},{reserve:3,intake:8},{reserve:-1,intake:8},{lend:1}])
 assert.throws(()=>routeReports(rows,[],1,0,2,"local",0,bad));
// A report from a new site wins the next open place without eviction.
const toy=[19,19,19,19,19,20,19].map(site=>({site}));
const sim=lend=>routeReports(toy,[19],1,6,4,"local",0,{intake:4,reserve:1,lend});
assert.deepEqual(sim(false).admitted.slice(0,2),[1,8]);
assert.equal(sim(false).admitted[5],6);
assert.equal(sim(true).admitted[5],8);
assert.equal(sim(true).admitted[4],9);
console.log("Reservation invariants, priority, site waits and baseline checks passed");
