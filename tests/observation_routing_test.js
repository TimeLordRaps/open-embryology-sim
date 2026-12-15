"use strict";
const assert=require("node:assert/strict");
const {routeReports}=require("../src/observation_routing");
const {interleaveSites}=require("../src/observation_outage");
const {study}=require("../src/observation_replay");
const {plans,records,start,duration}=require("../fixtures/observation_routing.json");
const rows=interleaveSites(study());
assert.equal(plans.length,135);
assert.equal(new Set(records.map(r=>[r.id,r.seed,r.name].join(":"))).size,10800);
for(const {sites,capacity,policy,lag,peak,reportSteps,loans,worst} of plans){
 const p=routeReports(rows,sites,start,duration,capacity,policy,lag);
 const used=new Set();
 let remote=0;
 assert.equal(p.arrivals.length,rows.length);
 for(const [i,t] of p.arrivals.entries()){
   const site=p.processors[i],origin=rows[i].site;
   assert.ok(t>=i+1&&Number.isInteger(t));
   assert.ok(!sites.includes(site)||t<start||t>=start+duration);
   assert.equal(Math.floor((site-19)/capacity),(t-1)%(4/capacity));
   const key=t+"/"+site;
   assert.ok(!used.has(key));used.add(key);
   if(site!==origin){
     remote++;
     assert.notEqual(policy,"local");
     assert.ok(t-i-1>=lag);
     if(policy==="neighbors"){
       assert.ok([1,3].includes(Math.abs(site-origin)));
       assert.ok(!rows.some((r,j)=>r.site===site&&j<t&&p.arrivals[j]>=t));
     }
   }
 }
 assert.equal(remote,loans);
 assert.equal(p.peak,peak);
 assert.equal(Math.max(...p.arrivals.map((t,i)=>t-i-1)),worst);
 assert.equal(p.arrivals.reduce((n,t,i)=>n+t-i-1,0),reportSteps);
 for(const [t,n] of p.backlog.entries())assert.equal(n,Math.min(t,rows.length)-p.arrivals.filter(x=>x<=t).length);
 assert.equal(p.backlog.at(-1),0);
 if(sites.join()==="19,20"&&capacity===2&&lag===3){
   const subset=records.filter(r=>r.id===sites.join("-")+"/2/3/"+policy&&r.name==="positive");
   const delays=subset.filter(x=>x.status==="detected").map(x=>x.elapsed).sort((a,b)=>a-b);
   console.log(policy,reportSteps,worst,remote,delays.length,(delays[Math.floor(delays.length/2)]+delays[Math.floor((delays.length-1)/2)])/2);
 }
}
assert.throws(()=>routeReports(rows,[],1,1,3,"local",0));
assert.throws(()=>routeReports(rows,[],1,1,1,"neighbors",-1));
