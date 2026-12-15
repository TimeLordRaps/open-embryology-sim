"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");

const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const {tally,dates}=require("./allocation_wait_dates");
const calendar=process.argv[2]==="--calendar";
if(process.argv.length>2&&(!calendar||process.argv.length!==3))throw RangeError("Expected --calendar or no arguments");
const data=require("../fixtures/allocation_contact_access.json");
const key=r=>JSON.stringify([r.kind,r.rate,r.shock,r.cap,r.reserve,r.every,r.id]);
const rows=new Map(data.map(r=>[key(r),{key:JSON.parse(key(r)),n:0,counts:{}}]));
const ledger=build((result,plan,rule,trial,context)=>{
 if(rule!=="hold")return;
 const row=rows.get(key({...plan,...context}));
 row.n++;
 const access=profile(plan.id,"both");
 const cache=new Map();
 function draw(site,t,r,a,day){
   if(calendar)a=day+1; // disjoint from attempt indices 0 and 1
   const k=(r.cohort*121+r.planned)*122+a;
   if(!cache.has(k))cache.set(k,availability(site,t,r,a));
   return cache.get(k);
 }
 let original;
 const baseline=[new Set(),new Set()];
 const open=result.entries.filter(r=>r.closed===null);
 const id=r=>r.cohort*121+r.planned;
 assert.equal(new Set(open.map(id)).size,open.length);
 for(const interval of [0,28,14,7]){
   const {log,load}=standby(result,plan,trial,1,2,.5,draw,"oldest",access,interval===7?true:interval||false);
   const events=dates(log,id);
   if(!interval)original=events;
   row.waits??={};
   const waits=row.waits[interval]??=Array.from({length:4},()=>Array(9).fill(0));
   const c=row.counts[interval]??=[0,0,0,0,0,0,0];
   const outcomes=interval?[new Set(),new Set()]:baseline;
   for(const x of log){
     if(x.known<=106&&x.day-x.known<=14)outcomes[0].add(id(x));
     if(x.accepted)outcomes[1].add(id(x));
   }
   for(const r of open){
     const j=access.limited(r.cohort)?0:2;
     for(let m=0;m<2;m++){
       tally(waits[j+m],original.get(id(r))?.[m],events.get(id(r))?.[m]);
       if(outcomes[m].has(id(r)))c[j+m]++;
       else if(baseline[m].has(id(r)))c[5+m]++;
     }
   }
   load.forEach((n,i)=>{if(n>plan.cap){assert(interval&&(i+1)%interval===0&&n===plan.cap+1);c[4]++;}});
 }
});
assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
assert.equal(rows.size,2016);
const previous=require("../fixtures/allocation_balance.json");
assert.equal(previous.length,rows.size);
for(const r of previous){
 const row=rows.get(JSON.stringify(r.key));
 assert.equal(row.n,r.n);
 if(calendar)continue;
 assert.deepEqual(row.counts[0].slice(0,5),r.counts.base);
 assert.deepEqual(row.counts[7].slice(0,5),r.counts.extra);
}
require("node:fs").writeFileSync(require("node:path").join(__dirname,calendar?"allocation_calendar_draw.json":"allocation_interval.json"),JSON.stringify([...rows.values()]));
console.log(data.reduce((s,r)=>s+r.n*4,0),"runs");
