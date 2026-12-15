"use strict";
const assert=require("node:assert/strict");
const {populations,aggregate}=require("../src/allocation_retention_replication");
const {run}=require("../src/allocation_retention_trend");
const data=require("../fixtures/allocation_retention_replication.json");
const sixth=require("../fixtures/allocation_retention_trend.json");
const old=[require("../fixtures/allocation_cohort_replay.json").manifest,require("../fixtures/allocation_access_holdout.json").source,require("../fixtures/allocation_adaptive_width.json").source,require("../fixtures/allocation_guarded_width.json").fresh.source,require("../fixtures/allocation_repeat_switch.json").source,sixth.source];
const used=new Set(old.flat().flatMap(m=>[m.seed,m.noise]));
assert.deepEqual(data.map(({id,source})=>({id,source})),populations());
for(const p of data){
 assert.equal(p.source.length,1440);
 for(const m of p.source)for(const v of [m.seed,m.noise]){
   assert.ok(v&&!used.has(v));used.add(v);
 }
 const expected=new Set();
 for(const direction of ["rise","fall"])for(const pattern of ["even","majority","change"])for(const every of [5,10])for(const outage of [true,false])expected.add(JSON.stringify([direction,pattern,every,outage]));
 for(const g of p.groups){
   assert.ok(expected.delete(JSON.stringify([g.direction,g.pattern,g.every,g.outage])));
   assert.equal(g.n,2160);
   for(const k of ["week","spread","base","trend"]){
     const x=g[k];
     assert.ok(x.covered>=g.base.covered&&x.covered<=2160&&x.interval>=x.width&&x.width>0);
   }
 }
 assert.equal(expected.size,0);
}
assert.throws(()=>aggregate(sixth.rows.slice(1)));
assert.throws(()=>aggregate([...sixth.rows,sixth.rows[0]]));
for(const direction of ["rise","fall"])for(const [a,b] of [["week","spread"],["trend","week"],["trend","base"]]){
 const delta=data.map(p=>{
   const groups=p.groups.filter(g=>g.direction===direction);
   const mean=k=>groups.reduce((s,g)=>s+g[k].interval,0)/25920;
   return mean(a)-mean(b);
 });
 console.log(direction,a,b,delta.filter(x=>x<0).length,...[Math.min(...delta),Math.max(...delta),delta.reduce((s,x)=>s+x)/8].map(x=>x.toFixed(4)));
}
assert.deepEqual(aggregate(run(12,data[0].source).rows),data[0].groups);
console.log("All seeds disjoint, settings complete, invalid aggregates rejected, population seven reproduced");
