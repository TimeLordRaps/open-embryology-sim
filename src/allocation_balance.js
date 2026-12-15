"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {summarize}=require("./allocation_queue_priority");
const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const data=require("../fixtures/allocation_contact_access.json");
const key=r=>JSON.stringify([r.kind,r.rate,r.shock,r.cap,r.reserve,r.every,r.id]);
const rows=new Map(data.map(r=>[key(r),{key:JSON.parse(key(r)),n:0,counts:{}}]));
const ledger=build((result,plan,rule,trial,context)=>{
 if(rule!=="hold")return;
 const row=rows.get(key({...plan,...context}));
 row.n++;
 const access=profile(plan.id,"both");
 const cache=new Map();
 function draw(site,t,r,a){
   const k=(r.cohort*121+r.planned)*2+a;
   if(!cache.has(k))cache.set(k,availability(site,t,r,a));
   return cache.get(k);
 }
 for(const [name,p,weekly] of [["base","oldest",false],["tie","tie",false],["extra","oldest",true],["combined","tie",true]]){
   const {log,load}=standby(result,plan,trial,1,2,.5,draw,p,access,weekly);
   const c=row.counts[name]??=[0,0,0,0,0];
   summarize(result.entries,log).forEach((v,i)=>{
     const j=access.limited(i+1)?0:2;
     c[j]+=v.within;c[j+1]+=v.recovered;
   });
   load.forEach((n,i)=>{if(n>plan.cap){assert(weekly&&(i+1)%7===0&&n===plan.cap+1);c[4]++;}});
 }
});
assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
assert.equal(rows.size,2016);
for(const r of data){
 const row=rows.get(key(r));
 assert.equal(row.n,r.n);
 const expected=[0,0,0,0,0];
 r.stats.both.oldest.forEach((v,i)=>{
   const j=(i+1+r.id)%2*2;
   expected[j]+=v.within;expected[j+1]+=v.recovered;
 });
 assert.deepEqual(row.counts.base,expected);
}
require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_balance.json"),JSON.stringify([...rows.values()]));
console.log(data.reduce((s,r)=>s+r.n*4,0),"runs");
