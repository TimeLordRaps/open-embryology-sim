"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const {dates,tally}=require("./allocation_wait_dates");
const id=r=>r.cohort*121+r.planned;
const {reserved}=require("./allocation_staggered");
// Inputs for each step contain only today's capacity and newly eligible requests.
function makeQueue(interval,access,draw){
 let last=0;
 const queue=[];
 return function step(day,free,arrivals){
   assert(day===last+1&&Number.isInteger(free)&&free>=0);
   last=day;
   for(const r of arrivals)queue.push({r,known:day-1,tries:0,early:false});
   queue.sort((a,b)=>a.known-b.known||a.r.planned-b.r.planned||a.r.cohort-b.r.cohort);
   const today=[];
   function offer(x,extra){
     const {r,known}=x;
     if(extra)x.early=true;
     else x.tries++;
     const accepted=draw(r,day)<access.attendance(r.cohort);
     today.push({day,known,cohort:r.cohort,planned:r.planned,accepted,extra});
     x.remove=accepted||x.tries===2;
   }
   for(const x of queue){
     if(today.length>=free)break;
     if(access.reachable(x.r.cohort,day))offer(x,false);
   }
   if(interval&&day%interval===0){
     const next=queue.find(x=>!x.tries&&!x.early&&access.reachable(x.r.cohort,day));
     if(next)offer(next,true);
   }
   for(let i=queue.length-1;i>=0;i--)if(queue[i].remove)queue.splice(i,1);
   return today;
 };
}
function replay(result,plan,days,access,draw){
 const step=makeQueue(days,access,draw),actual=[];
 const free=result.live.map((v,i)=>plan.cap-v.length-reserved(i+1,plan.reserve));
 const due=Array.from({length:121},()=>[]);
 for(const r of result.entries){
   if(r.status==="same"||r.status==="later")free[r.closed-1]--;
   if(r.closed!==null)continue;
   const known=r.arrival===null?r.planned:Math.max(r.opens,r.arrival);
   if(known<120)due[known+1].push({cohort:r.cohort,planned:r.planned});
 }
 for(let d=1;d<=120;d++)actual.push(...step(d,free[d-1],due[d]));
 return actual;
}
module.exports={makeQueue};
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
   assert.deepEqual(replay(result,plan,0,access,draw).map(({extra,...x})=>x),log);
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
     const actual=replay(result,plan,days,access,draw);
     const stats=row.stats[days]??={offers:0,regular:0,baseline:0,third:0,returns:[Array(9).fill(0),Array(9).fill(0)]};
     const extra=actual.filter(x=>x.extra).length;
     stats.offers+=extra;stats.regular+=actual.length-extra;stats.baseline+=log.length;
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
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_adaptive_offer.json"),JSON.stringify([...rows.values()]));
 console.log(reference.reduce((n,r)=>n+r.n*3,0),"adaptive schedules");
}
