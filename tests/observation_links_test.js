"use strict";
const assert=require("node:assert/strict");
const {routeReports}=require("../src/observation_routing");
const {interleaveSites}=require("../src/observation_outage");
const {study}=require("../src/observation_replay");
const {plans,records}=require("../fixtures/observation_links.json");
const rows=interleaveSites(study());
assert.equal(plans.length,120);
assert.equal(new Set(records.map(r=>[r.id,r.seed,r.name].join(":"))).size,9600);
for(const {id,sites,policy,link,waiting,uploadWait,peakBuffered,remote,worst} of plans){
 const p=routeReports(rows,sites,71,40,2,policy,3,link);
 const open=(site,t)=>!link.isolated.includes(site)||t<71||t>130||
    (link.period!==0&&(t-70)%link.period===0);
 const counts=new Map();
 assert.equal(p.arrivals.length,rows.length);
 assert.equal(p.reportSteps,waiting);
 assert.equal(Math.max(...p.buffered),peakBuffered);
 assert.equal(Math.max(...p.arrivals.map((t,i)=>t-i-1)),worst);
 assert.equal(p.loans.reduce((a,b)=>a+b),remote);
 assert.equal(p.arrivals.reduce((a,t,i)=>a+t-p.processed[i],0),uploadWait);
 assert.equal(p.arrivals.reduce((a,t,i)=>a+t-i-1,0),waiting);
 for(const [i,row] of rows.entries()){
   const site=p.processors[i],done=p.processed[i],sent=p.arrivals[i];
   assert.ok(sent>=done&&done>=i+1&&open(site,sent));
   if(site!==row.site)assert.ok(open(site,done)&&open(row.site,done));
   const key=site+"/"+sent;
   counts.set(key,(counts.get(key)||0)+1);
   assert.ok(counts.get(key)<=link.upload);
 }
 for(const [t,n] of p.buffered.entries()){
   assert.equal(n,p.processed.filter((done,i)=>done<=t&&p.arrivals[i]>t).length);
   assert.equal(p.backlog[t],Math.min(rows.length,t)-p.arrivals.filter(x=>x<=t).length);
 }
 if(!link.isolated.length)assert.deepEqual(p.arrivals,p.processed);
 if(["2/neighbors/0/0/4","2/neighbors/2/0/4","2/neighbors/2/5/4","2/neighbors/2/5/1","0/local/4/0/4"].includes(id)){
   const hits=records.filter(r=>r.id===id&&r.name==="positive"&&r.status==="detected").map(r=>r.elapsed).sort((a,b)=>a-b);
   const n=hits.length;
   console.log(id,waiting,uploadWait,peakBuffered,remote,n,(hits[Math.floor(n/2)]+hits[Math.floor((n-1)/2)])/2);
 }
}
assert.throws(()=>routeReports(rows,[],1,0,1,"local",0,{upload:0}));
assert.throws(()=>routeReports(rows,[],1,0,1,"local",0,{period:-1}));
const last=routeReports(rows,[],1,0,4,"local",0,{isolated:[19,20,21,22],from:211,length:100});
assert.equal(last.processed[210],211);
assert.equal(last.arrivals[210],311);
