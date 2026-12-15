"use strict";
const assert=require("node:assert/strict");
const {standby}=require("./allocation_standby");
const {build,rules}=require("./allocation_repeat_ledger");
const policies=["oldest","first","rotate"];
function summarize(entries,log){
 const cohorts=Array.from({length:12},()=>({open:0,offered:0,recovered:0,offers:0,eligible:0,within:0,capped:0}));
 const times=new Map();
 for(const x of log){
   const key=x.cohort*121+x.planned;
   if(!times.has(key))times.set(key,x.day);
   const c=cohorts[x.cohort-1];
   c.offers++;
   c.recovered+=+x.accepted;
 }
 for(const r of entries){
   if(r.closed!==null)continue;
   const known=r.arrival===null?r.planned:Math.max(r.opens,r.arrival);
   const first=times.get(r.cohort*121+r.planned);
   const c=cohorts[r.cohort-1];
   c.open++;c.offered+=+(first!==undefined);
   // Only include misses with a complete 14-day observation window.
   if(known<=106){
     const wait=first===undefined?Infinity:first-known;
     c.eligible++;c.within+=+(wait<=14);c.capped+=Math.min(14,wait);
   }
 }
 return cohorts;
}
function study(){
 const groups=new Map();
 const ledger=build((result,plan,rule,trial,context)=>{
   const {cap,reserve,every,id}=plan;
   const spec={...context,cap,reserve,every,id,rule};
   const key=JSON.stringify(spec);
   if(!groups.has(key))groups.set(key,{...spec,n:0,stats:{}});
   const g=groups.get(key);g.n++;
   for(const policy of policies){
     const {log}=standby(result,plan,trial,1,2,.5,undefined,policy);
     const current=summarize(result.entries,log);
     if(!g.stats[policy])g.stats[policy]=current;
     else current.forEach((r,i)=>{for(const k in r)g.stats[policy][i][k]+=r[k];});
   }
 });
 assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
 const rows=[...groups.values()];
 const reference=require("../fixtures/allocation_standby.json");
 const byKey=new Map(reference.map(x=>[[x.id,x.kind,x.rate,x.shock,x.cap,x.reserve,x.every].join("/"),x]));
 for(const r of rows){
   const original=byKey.get([r.id,r.kind,r.rate,r.shock,r.cap,r.reserve,r.every].join("/"));
   const ref=original.totals[rules.indexOf(r.rule)*6+1];
   assert.equal(r.n,original.n);
   for(const f of ["open","offers","recovered"])assert.equal(r.stats.oldest.reduce((s,c)=>s+c[f],0),ref[f]);
 }
 return rows;
}
module.exports={summarize,policies};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_queue_priority.json"),JSON.stringify(study()));
