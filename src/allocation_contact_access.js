"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {summarize,policies}=require("./allocation_queue_priority");
const {build}=require("./allocation_repeat_ledger");
const scenarios=["baseline","contact","attendance","both"];
function profile(site,key){
 if(!scenarios.includes(key))throw RangeError("Invalid scenario");
 const limited=c=>(c+site)%2===0;
 return {limited,
   reachable:(c,d)=>!limited(c)||!["contact","both"].includes(key)||[0,3].includes((d-1+c+site)%7),
   attendance:c=>!["attendance","both"].includes(key)?.5:limited(c)?.25:.75};
}
function study(){
 const groups=new Map();
 const ledger=build((result,plan,rule,trial,context)=>{
   if(rule!=="hold")return;
   const {id,cap,reserve,every}=plan;
   const spec={id,cap,reserve,every,...context},key=JSON.stringify(spec);
   if(!groups.has(key))groups.set(key,{...spec,n:0,stats:{}});
   const g=groups.get(key);g.n++;
   const cache=new Map();
   function draw(site,t,r,attempt){
     const k=(r.cohort*121+r.planned)*2+attempt;
     if(!cache.has(k))cache.set(k,availability(site,t,r,attempt));
     return cache.get(k);
   }
   for(const scenario of scenarios){
     const access=profile(id,scenario);
     const stats=g.stats[scenario]??={};
     for(const p of policies){
       const {log}=standby(result,plan,trial,1,2,.5,draw,p,access);
       const current=summarize(result.entries,log);
       if(!stats[p])stats[p]=current;
       else current.forEach((c,i)=>{for(const f in c)stats[p][i][f]+=c[f];});
     }
   }
 });
 assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
 const rows=[...groups.values()];
 const reference=require("../fixtures/allocation_queue_priority.json").filter(x=>x.rule==="hold");
 const index=r=>[r.id,r.cap,r.reserve,r.every,r.kind,r.rate,r.shock].join("/");
 const lookup=new Map(reference.map(r=>[index(r),r]));
 assert.equal(rows.length,2016);
 for(const r of rows){
   const old=lookup.get(index(r));
   assert.equal(old.n,r.n);
   assert.deepEqual(old.stats,r.stats.baseline);
 }
 return rows;
}
module.exports={profile,scenarios};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_contact_access.json"),JSON.stringify(study()));
