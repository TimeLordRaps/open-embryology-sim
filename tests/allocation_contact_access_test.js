"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const {profile,scenarios}=require("../src/allocation_contact_access");
const {policies}=require("../src/allocation_queue_priority");
const plan={id:19,cap:1,reserve:false};
const item=(cohort,planned)=>({cohort,planned,arrival:null,closed:null,status:"cancelled"});
const result={entries:[item(1,1),item(2,1)],live:Array.from({length:120},()=>[])};
for(const policy of policies){
 const a=standby(result,plan,0,1,2,.5,()=>0,policy,{reachable:(c,d)=>c===2||d>=6,attendance:()=>1});
 assert.deepEqual(a.log.map(x=>[x.day,x.cohort]),[[2,2],[6,1]]);
 const b=standby(result,plan,0,1,2,.5,()=>assert.fail("Unreachable draw"),policy,{reachable:()=>false});
 assert.equal(b.totals.waiting,2);assert.equal(b.totals.offers,0);
 const c=standby(result,plan,0,1,2,.5,()=>.5,policy,profile(19,"both"));
 assert.deepEqual(c.log.map(x=>x.cohort).sort(),[1,1,2]);
 assert.ok(c.log.every(x=>x.accepted===(x.cohort===2)));
 assert.ok(c.log.every(x=>profile(19,"both").reachable(x.cohort,x.day)));
}
for(const id of [19,20,21,22]){
 const p=profile(id,"both");
 for(let i=1;i<=12;i++){
   const days=Array.from({length:7},(_,d)=>d+1).filter(d=>p.reachable(i,d));
   assert.equal(days.length,p.limited(i)?2:7);
   assert.equal(p.attendance(i),p.limited(i)?.25:.75);
 }
}
console.log("Contact skip, no slot charge, retries, attendance and calendars passed");
const data=require("../fixtures/allocation_contact_access.json");
let n=0;
for(const r of data)for(const k of scenarios)for(const p of policies){
 n+=r.n;
 const group=r.stats[k][p];
 for(const [i,c] of group.entries()){
   const ref=r.stats.baseline.oldest[i];
   assert.equal(c.open,ref.open);assert.equal(c.eligible,ref.eligible);
   assert.ok(c.within<=c.eligible&&c.within<=c.offered&&c.offered<=c.open&&c.recovered<=c.offered);
   assert.ok(c.offers>=c.offered&&c.offers<=2*c.offered&&c.capped<=14*c.eligible);
 }
}
assert.equal(n,252288);
console.log(n,"policy runs");
const sample=data.filter(r=>r.kind==="independent"&&r.rate===20&&r.shock==="individual"&&r.cap===2&&r.reserve&&r.every===10);
for(const k of scenarios)for(const p of policies){
 const groups=[true,false].map(l=>sample.flatMap(r=>r.stats[k][p].filter((_,i)=>profile(r.id,k).limited(i+1)===l)));
 const sum=(a,f)=>a.reduce((s,c)=>s+c[f],0);
 console.log(k,p,...groups.map(a=>(100*sum(a,"within")/sum(a,"eligible")).toFixed(1)),(sum(groups.flat(),"recovered")/48).toFixed(2));
}

const settings=new Map();
for(const row of data){
 const key=JSON.stringify([row.kind,row.rate,row.shock,row.cap,row.reserve,row.every]);
 if(!settings.has(key))settings.set(key,new Set());
 const sites=settings.get(key);
 sites.add(row);
}
assert.equal(settings.size,504);
for(const scenario of scenarios){
 let eligible=0,gain=0,loss=0;
 for(const sites of settings.values()){
   assert.equal(new Set([...sites].map(r=>r.id)).size,4);
   function total(policy,field){
     return [...sites].flatMap(r=>r.stats[scenario][policy].filter((_,i)=>profile(r.id,scenario).limited(i+1)))
       .reduce((sum,c)=>sum+c[field],0);
   }
   if(!total("first","eligible"))continue;
   eligible++;
   if(total("first","within")>total("oldest","within")){
     gain++;
     if(total("first","recovered")<total("oldest","recovered"))loss++;
   }
 }
 console.log(scenario,{eligible,gain,loss});
}
