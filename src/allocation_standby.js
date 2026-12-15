"use strict";
const assert=require("node:assert/strict");
const {build,rules}=require("./allocation_repeat_ledger");
const {reserved}=require("./allocation_staggered");
const {createHash}=require("node:crypto");
function availability(site,trial,r,attempt){
 return createHash("sha256").update([site,trial,r.cohort,r.planned,attempt].join("/")).digest().readUInt32LE()/2**32;
}
// Standby offers follow all original bookings and same-day individual completions.
// Moved visits stay booked until their actual date. A cancellation is known on its planned date.
function standby(result,plan,trial,delay,attempts,show,draw=availability,priority="oldest",access=null,weekly=false){
 if(![false,true,14,28].includes(weekly))throw RangeError("Invalid standby interval");
 const interval=weekly===true?7:weekly;
 const capacity=day=>plan.cap+Number(interval&&day%interval===0);
 if(!["oldest","first","rotate","window","tie"].includes(priority))throw RangeError("Invalid priority");
 let cursor=1;
 if(![1,7].includes(delay)||![1,2].includes(attempts)||![.5,1].includes(show))throw RangeError("Invalid return policy");
 const load=result.live.map((v,i)=>v.length+reserved(i+1,plan.reserve));
 const due=Array.from({length:121},()=>[]);
 const totals={open:0,offers:0,missed:0,recovered:0,late:0,waiting:0,exhausted:0,days:0};
 const log=[];
 const defer=(x,day)=>{
   if(day>120)totals.late++;
   else due[day].push(x);
 };
 for(const r of result.entries){
   if(r.status==="same"||r.status==="later")load[r.closed-1]++;
   if(r.closed!==null)continue;
   const known=r.arrival===null?r.planned:Math.max(r.opens,r.arrival);
   totals.open++;
   defer({r,known,used:0},known+delay);
 }
 const queue=[];
 for(let day=1;day<=120;day++){
   queue.push(...due[day]);
   if(!queue.length)continue;
   queue.sort((a,b)=>(priority==="first"?a.used-b.used:0)||a.known-b.known||a.r.planned-b.r.planned||a.r.cohort-b.r.cohort);
   while(queue.length&&load[day-1]<capacity(day)){
     let index=-1;
     // Use the declared contact calendar only, never future attendance draws.
     const distance=x=>(x.r.cohort-cursor+12)%12;
     for(let i=0;i<queue.length;i++){
       if(access&&!access.reachable(queue[i].r.cohort,day))continue;
       if(priority==="window"||priority==="tie"){
         if(priority==="tie"&&index>=0&&queue[i].known!==queue[index].known)break;
         if(index<0)index=i;
         if(access&&!access.reachable(queue[i].r.cohort,day+1)){index=i;break;}
         continue;
       }
       if(index<0||distance(queue[i])<distance(queue[index]))index=i;
       if(priority!=="rotate")break;
     }
     if(index<0)break;
     const x=queue.splice(index,1)[0];
     cursor=x.r.cohort%12+1;
     const chance=access?access.attendance(x.r.cohort):show;
     if(!Number.isFinite(chance)||chance<0||chance>1)throw RangeError("Invalid attendance");
     const accepted=chance===1||draw(plan.id,trial,x.r,x.used,day)<chance;
     log.push({day,known:x.known,cohort:x.r.cohort,planned:x.r.planned,accepted});
     load[day-1]++;
     totals.offers++;x.used++;
     if(accepted){totals.recovered++;totals.days+=day-x.known;}
     else{
       totals.missed++;
       if(x.used<attempts)defer(x,day+delay);
       else totals.exhausted++;
     }
   }
 }
 totals.waiting=queue.length;
 assert.equal(totals.open,totals.recovered+totals.late+totals.waiting+totals.exhausted);
 assert.equal(totals.offers,totals.missed+totals.recovered);
 assert.ok(load.every((n,i)=>n<=capacity(i+1)));
 return {totals,log,load};
}
function study(){
 const groups=new Map();
 const baseline=build((result,plan,rule,trial)=>{
   const {kind,cap,reserve,every}=plan;
   const key=[kind,cap,reserve,every].join("/");
   let g=groups.get(key);
   if(!g){g={kind,cap,reserve,every,records:[]};groups.set(key,g);}
   if(rule===rules[0])g.records.push({trial,id:plan.id,values:[]});
   const values=g.records.at(-1).values;
   for(const delay of [1,7])for(const show of [.5,1])for(const attempts of [1,2]){
     if(show===1&&attempts===2)continue;
     values.push(standby(result,plan,trial,delay,attempts,show).totals);
   }
 });
 assert.deepEqual(baseline,require("../fixtures/allocation_repeat_ledger.json"));
 const offsets=new Map();
 // Ledger rows arrive in site, arrival-pattern, disruption, capacity order.
 const summary=baseline.map(({trials,...spec})=>{
   const {kind,cap,reserve,every}=spec,key=[kind,cap,reserve,every].join("/");
   const start=offsets.get(key)||0;
   const records=groups.get(key).records.slice(start,start+trials.length);
   offsets.set(key,start+trials.length);
   assert.ok(records.every((r,i)=>r.id===spec.id&&r.trial===i&&r.values.length===24));
   const totals=records[0].values.map((v,j)=>Object.fromEntries(Object.keys(v).map(f=>[f,records.reduce((s,r)=>s+r.values[j][f],0)])));
   return {...spec,n:records.length,totals};
 });
 return summary;
}
module.exports={standby,study,availability};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_standby.json"),JSON.stringify(study()));
