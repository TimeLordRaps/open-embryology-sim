"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const id=x=>x.cohort*121+x.planned;
function thirdQueue(access,draw,budget=Infinity,meter=null,rotate=false){
 if(budget!==Infinity&&(!Number.isSafeInteger(budget)||budget<0))throw RangeError("Invalid minutes");
 if(![false,true,"once"].includes(rotate))throw RangeError("Invalid outreach order");
 const moved=new Set();
 const missed=new Set(),waiting=[];
 let last=0;
 return (day,ordinary,spare,added)=>{
   assert(day===last+1&&Number.isInteger(spare)&&spare>=0&&typeof added==="boolean");
   last=day;
   const out=[],deferred=[];
   let left=budget,failed=0;
   for(let i=0;i<waiting.length&&out.length<spare+Number(added);){
     if(left<20){
       if(meter)meter.limited++;
       break;
     }
     left-=5;
     if(meter)meter.contacts++;
     const x=waiting[i];
     if(!access.reachable(x.cohort,day)){
       if(rotate===true)deferred.push(...waiting.splice(i,1));
       else {i++;failed++;}
       continue;
     }
     left-=15;
     waiting.splice(i,1);
     out.push({...x,day,extra:out.length>=spare,accepted:draw(x,day)<access.attendance(x.cohort)});
   }
   // Today's second misses enter only after today's third offers.
   for(const x of ordinary){
     assert.equal(x.day,day);
     if(x.accepted)continue;
     if(missed.has(id(x)))waiting.push(x);
     else missed.add(id(x));
   }
   // Unanswered requests occupy the prefix after reached requests are removed.
   // Swap disjoint neighbors only, never deferring the same request twice.
   if(rotate==="once"){
     for(let i=0;i<failed&&i+1<waiting.length;i++){
       const key=id(waiting[i]);
       if(moved.has(key))continue;
       moved.add(key);
       [waiting[i],waiting[i+1]]=[waiting[i+1],waiting[i]];
       i++;
     }
   }
   if(deferred.length)waiting.push(...deferred);
   return out;
 };
}
module.exports={thirdQueue};
if(require.main===module){
 const ref=require("../fixtures/allocation_calendar_draw.json");
 const rows=new Map(ref.map(r=>[JSON.stringify(r.key),{key:r.key,n:0,base:[0,0],stats:{}}]));
 const ledger=build((result,plan,rule,trial,context)=>{
   if(rule!=="hold")return;
   const {kind,rate,shock,cap,reserve,every,id:site}={...plan,...context};
   const row=rows.get(JSON.stringify([kind,rate,shock,cap,reserve,every,site]));
   row.n++;
   const access=profile(site,"both");
   const draw=(r,d)=>availability(site,trial,r,d+1);
   const {log,load}=standby(result,plan,trial,1,2,.5,(_,t,r,a,d)=>draw(r,d),"oldest",access);
   const daily=Array.from({length:121},()=>[]),attempts=new Map(),returned=new Set();
   for(const x of log){
     daily[x.day].push(x);
     attempts.set(id(x),(attempts.get(id(x))||0)+1);
     if(x.accepted){returned.add(id(x));row.base[+!access.limited(x.cohort)]++;}
   }
   let reference;
   for(const interval of [0,28,14,7]){
     const stats=row.stats[interval]??={spare:0,extra:0,gains:[0,0],new:0,lost:0};
     const step=thirdQueue(access,draw),seen=new Set(),success=new Set();
     for(let day=1;day<=120;day++){
       const added=interval!==0&&day%interval===0;
       const out=step(day,daily[day],cap-load[day-1],added);
       assert(out.length+load[day-1]<=cap+Number(added));
       for(const x of out){
         const k=id(x);
         assert(attempts.get(k)===2&&!seen.has(k)&&!returned.has(k));
         seen.add(k);
         stats[x.extra?"extra":"spare"]++;
         if(x.accepted){success.add(k);stats.gains[+!access.limited(x.cohort)]++;}
       }
     }
     if(!interval)reference=success;
     for(const k of success)if(!reference.has(k))stats.new++;
     for(const k of reference)if(!success.has(k))stats.lost++;
   }
 });
 assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
 for(const r of ref){
   const row=rows.get(JSON.stringify(r.key));
   assert.equal(row.n,r.n);
   assert.deepEqual(row.base,[r.counts[0][1],r.counts[0][3]]);
 }
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_third_queue.json"),JSON.stringify([...rows.values()]));
 console.log(ref.reduce((n,r)=>n+r.n*4,0),"schedules");
}
