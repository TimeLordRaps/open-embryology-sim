"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const {dates,tally}=require("./allocation_wait_dates");
const id=r=>r.cohort*121+r.planned;
function protect(open,log,interval,access,draw){
 const offered=new Set(),done=new Set(),actual=[],bonus=[];
 let cursor=0,unused=0;
 const queue=open.map(r=>({r,known:r.arrival===null?r.planned:Math.max(r.opens,r.arrival)}))
   .sort((a,b)=>a.known-b.known||a.r.planned-b.r.planned||a.r.cohort-b.r.cohort);
 for(let day=1;day<=120;day++){
   while(cursor<log.length&&log[cursor].day===day){
     const x=log[cursor++];
     if(done.has(id(x))){unused++;continue;}
     actual.push(x);
     offered.add(id(x));
     if(x.accepted)done.add(id(x));
   }
   if(day%interval)continue;
   const candidate=queue.find(({r,known})=>known<day&&!offered.has(id(r))&&access.reachable(r.cohort,day));
   if(!candidate)continue;
   const {r,known}=candidate;
   const accepted=draw(r,day)<access.attendance(r.cohort);
   const x={cohort:r.cohort,planned:r.planned,known,day,accepted};
   actual.push(x);bonus.push(x);offered.add(id(r));
   if(accepted)done.add(id(r));
 }
 assert.equal(cursor,log.length);
 assert.equal(actual.length,log.length+bonus.length-unused);
 return {actual,bonus,unused};
}
module.exports={protect};
if(require.main===module){
 const reference=require("../fixtures/allocation_calendar_draw.json");
 const rows=new Map(reference.map(r=>[JSON.stringify(r.key),{key:r.key,n:0,base:[0,0,0,0],stats:{}}]));
 const ledger=build((result,plan,rule,trial,context)=>{
   if(rule!=="hold")return;
   const {kind,rate,shock,cap,reserve,every,id:site}={...plan,...context};
   const row=rows.get(JSON.stringify([kind,rate,shock,cap,reserve,every,site]));
   row.n++;
   const access=profile(site,"both");
   const draw=(r,d)=>availability(site,trial,r,d+1);
   const {log}=standby(result,plan,trial,1,2,.5,(_,t,r,a,d)=>draw(r,d),"oldest",access);
   const open=result.entries.filter(r=>r.closed===null);
   const base=dates(log,id);
   for(const r of open){
     const [first,returned]=base.get(id(r))||[];
     const known=r.arrival===null?r.planned:Math.max(r.opens,r.arrival);
     const j=access.limited(r.cohort)?0:2;
     if(known<=106&&first-known<=14)row.base[j]++;
     if(returned)row.base[j+1]++;
   }
   for(const days of [28,14,7]){
     const {actual,bonus,unused}=protect(open,log,days,access,draw);
     const stats=row.stats[days]??={offers:0,unused:0,third:0,returns:[Array(9).fill(0),Array(9).fill(0)]};
     stats.offers+=bonus.length;stats.unused+=unused;
     const attempts=new Map();
     for(const x of actual){
       const n=(attempts.get(id(x))||0)+1;
       assert(n<=3);
       if(n===3)stats.third++;
       attempts.set(id(x),n);
     }
     const after=dates(actual,id);
     for(const r of open){
       const old=base.get(id(r)),now=after.get(id(r));
       if(old)assert(now[0]<=old[0]);
       tally(stats.returns[access.limited(r.cohort)?0:1],old?.[1],now?.[1]);
     }
   }
 });
 assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
 for(const r of reference){
   const row=rows.get(JSON.stringify(r.key));
   assert.equal(row.n,r.n);
   assert.deepEqual(row.base,r.counts[0].slice(0,4));
 }
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_protected_offer.json"),JSON.stringify([...rows.values()]));
 console.log(reference.reduce((n,r)=>n+r.n*3,0),"protected schedules");
}
