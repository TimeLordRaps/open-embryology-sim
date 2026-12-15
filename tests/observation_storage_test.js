"use strict";
const assert=require("node:assert/strict");
const {routeReports}=require("../src/observation_routing");
const {interleaveSites}=require("../src/observation_outage");
const {study}=require("../src/observation_replay");
const {plans,records}=require("../fixtures/observation_storage.json");
const rows=interleaveSites(study());
assert.equal(plans.length,48);
assert.equal(new Set(records.map(r=>[r.id,r.seed,r.name].join("/"))).size,5760);
for(const x of plans){
 const {link,policy}=x;
 const p=routeReports(rows,[],71,0,2,policy,3,link);
 const total=a=>a.reduce((s,v)=>s+v,0);
 assert.equal(total(p.arrivals.map((t,i)=>t-i-1)),x.waiting);
 assert.equal(total(p.arrivals.map((t,i)=>t-p.processed[i])),x.uploadWait);
 assert.equal(Math.max(...p.arrivals.map((t,i)=>t-i-1)),x.worst);
 assert.equal(Math.max(...p.peakBox),x.peakBox);
 assert.equal(total(p.fullSlots),x.fullSlots);
 const boxes=[[],[],[],[]];
 for(let t=1;t<p.backlog.length;t++){
   const active=t%2?[19,20]:[21,22];
   assert.equal(p.fullSlots[t],active.filter(s=>boxes[s-19].length===link.storage).length);
   for(const [i,time] of p.processed.entries())if(time===t){
     assert.ok(active.includes(p.processors[i])&&i<t);
     boxes[p.processors[i]-19].push(i);
   }
   const peak=Math.max(...boxes.map(b=>b.length));
   assert.equal(peak,p.peakBox[t]);
   if(link.storage!==null)assert.ok(peak<=link.storage);
   for(const [j,box] of boxes.entries()){
     const online=j>=2||t<71||t>190||link.period===5&&(t-70)%5===0;
     if(online&&box.length){
       const event=link.order==="oldest"?box.shift():box.pop();
       assert.equal(p.arrivals[event],t);
     }
   }
   assert.equal(total(boxes.map(b=>b.length)),p.buffered[t]);
   assert.equal(p.backlog[t],Math.min(rows.length,t)-p.arrivals.filter(v=>v<=t).length);
 }
 assert.equal(p.backlog.at(-1),0);
 if(policy==="neighbors"&&link.period===5){
   const subset=records.filter(r=>r.id===x.id&&r.name==="positive");
   console.log(x.id,x.waiting,x.worst,total(p.loans),subset.filter(r=>r.status==="detected").length);
 }
}
for(const invalid of [{storage:0},{storage:1.5},{order:"random"}])
 assert.throws(()=>routeReports(rows,[],1,0,2,"local",0,invalid));
