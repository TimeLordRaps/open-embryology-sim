"use strict";
const assert=require("node:assert/strict");
const {minimal,simulate}=require("../src/observation_capacity");
const {cases}=require("../fixtures/observation_capacity.json");
const {clusterRequests}=require("../src/observation_demand");
const rows=require("../src/observation_outage").interleaveSites(require("../src/observation_replay").study());
assert.equal(new Set(cases.map(c=>[c.site,c.start,c.policy,c.intake,c.period].join("/"))).size,144);
for(const c of cases){
 const ordered=clusterRequests(rows,c.site,c.start);
 assert.equal(c.plans.length,32);
 for(const [mask,p] of c.plans.entries()){
   assert.equal(mask,p.mask);
   assert.ok(p.deliveryLate>=p.late&&p.deliveryMax>=p.intakeMax);
   assert.equal(p.deliveryLate===0,p.deliveryMax<=24);
   assert.equal(p.late===0,p.intakeMax<=24);
 }
 assert.deepEqual(simulate(ordered,c,31),c.plans[31]);
 for(const k of ["late","deliveryLate"]){
   const plans=minimal(c.plans,k);
   for(const p of plans){
     assert.equal(p[k],0);
     for(let m=p.mask;m;m=(m-1)&p.mask)assert.ok(c.plans[(m-1)&p.mask][k]>0);
   }
   for(const p of c.plans.filter(p=>!p[k]))assert.ok(plans.some(q=>(q.mask&p.mask)===q.mask));
 }
 if(c.blocked){
   const {request,site,due}=c.blocked;
   assert.equal(ordered[request-1].site,site);
   assert.ok([19,20].includes(site)&&request>=71&&due===request+24&&due<=110);
   assert.equal(c.policy,"local");
   assert.ok(c.plans.every(p=>p.deliveryLate>0));
 }else assert.ok(c.plans.some(p=>!p.deliveryLate));
}
for(const mask of [0,1,2,4,8,16,31])console.log(mask,...["late","deliveryLate"].map(key=>cases.filter(c=>!c.plans[mask][key]).length));
