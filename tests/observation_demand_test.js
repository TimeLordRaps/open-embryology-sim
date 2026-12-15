"use strict";
const assert=require("node:assert/strict");
const {clusterRequests}=require("../src/observation_demand");
const {study}=require("../src/observation_replay");
const {interleaveSites}=require("../src/observation_outage");
const {routeReports}=require("../src/observation_routing");
const base=interleaveSites(study()),{records}=require("../fixtures/observation_demand.json");
assert.equal(new Set(records.map(x=>[x.site,x.start,x.policy,x.intake,x.period,x.rule].join("/"))).size,432);
const counts={better:0,worse:0,tied:0};
for(const [i,r] of records.entries()){
 const rows=clusterRequests(base,r.site,r.start);
 assert.deepEqual(rows.slice(0,r.start-1),base.slice(0,r.start-1));
 assert.deepEqual(rows.slice(r.start+47),base.slice(r.start+47));
 for(const site of [19,20,21,22])assert.deepEqual(rows.filter(x=>x.site===site),base.filter(x=>x.site===site));
 if(r.rule!=="adaptive")continue;
 const equal=records[i-1];
 assert.equal(equal.rule,"equal");
 for(const k of ["site","start","policy","intake","period"])assert.equal(r[k],equal[k]);
 counts[r.waiting<equal.waiting?"better":r.waiting===equal.waiting?"tied":"worse"]++;
 const link={isolated:[19,20],from:71,length:120,period:r.period,upload:1,storage:2,intake:r.intake,reserve:1,lend:true,adaptive:true};
 const run=data=>routeReports(data,[19,20],71,40,2,r.policy,3,link);
 const p=run(rows);
 assert.equal(p.arrivals.reduce((n,t,j)=>n+t-j-1,0),r.waiting);
 assert.equal(Math.max(...p.arrivals.map((t,j)=>t-j-1)),r.worst);
 assert.equal(p.arrivals.filter(t=>t<=120).length,r.receivedAt120);
 for(const [j,t] of p.admitted.entries())assert.ok(j+1<=t&&t<=p.processed[j]);
 for(const [t,shares] of p.allocations.entries()){
   if(!t)continue;
   assert.equal(shares.reduce((s,x)=>s+x),r.intake);
   assert.ok(shares.every(x=>x>=1));
   assert.equal(p.withheld[t],0);
 }
 const cut=r.start+7;
 const altered=run([...rows.slice(0,cut),...rows.slice(cut).reverse()]);
 for(const field of ["allocations","deferred","backlog"])assert.deepEqual(p[field].slice(0,cut+1),altered[field].slice(0,cut+1));
}
const fixed=routeReports(base,[],1,0,2,"local",0,{intake:8,reserve:1,lend:true,adaptive:true});
assert.deepEqual(fixed.allocations[16],[2,2,2,2]);
assert.deepEqual(fixed.allocations[1],[5,1,1,1]);
assert.throws(()=>clusterRequests(base,19,165));
assert.throws(()=>routeReports(base,[],1,0,2,"local",0,{intake:8,reserve:1,adaptive:true}));
console.log(counts);
