"use strict";
const assert=require("node:assert/strict");
const {standby,availability}=require("./allocation_standby");
const {build}=require("./allocation_repeat_ledger");
const {profile}=require("./allocation_contact_access");
const id=x=>x.cohort*121+x.planned;
const {thirdQueue}=require("./allocation_third_queue");
const original=require("../fixtures/allocation_staff_minutes.json");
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
   for(const interval of [0,28,14,7]){
     const group=row.stats[interval]??={};

     for(const budget of [Infinity,20,40,80]){
       const pair=group[budget]??={};
       let reference;
       for(const mode of ["same","once"]){
       const stats=pair[mode]??={contacts:0,limited:0,offers:0,gains:[0,0],added:[0,0],lost:[0,0]};
       const step=thirdQueue(access,draw,budget,stats,mode==="once"?"once":false),success=new Map();
       for(let day=1;day<=120;day++){
         const added=interval!==0&&day%interval===0;
         const before=stats.contacts;
         const out=step(day,daily[day],cap-load[day-1],added);
         assert(5*(stats.contacts-before)+15*out.length<=budget);
         assert(out.length+load[day-1]<=cap+Number(added));
         stats.offers+=out.length;
         for(const x of out){
           const k=id(x);
           assert(attempts.get(k)===2&&!returned.has(k));
           if(x.accepted){success.set(k,+!access.limited(x.cohort));stats.gains[+!access.limited(x.cohort)]++;}
         }
       }
       if(!reference)reference=success;
       for(const [k,j] of success)if(!reference.has(k))stats.added[j]++;
       for(const [k,j] of reference)if(!success.has(k))stats.lost[j]++;
       }
     }
   }
 });
 assert.deepEqual(ledger,require("../fixtures/allocation_repeat_ledger.json"));
 assert.equal(original.length,rows.size);
 for(const r of original){
   const row=rows.get(JSON.stringify(r.key));
   assert.equal(row.n,r.n);
   assert.deepEqual(row.base,r.base);
   for(const [d,s] of Object.entries(r.stats)){
     for(const [budget,prior] of Object.entries(s)){
       const u=row.stats[d][budget].same;
       for(const f of ["offers","gains","contacts","limited"])assert.deepEqual(u[f],prior[f]);
     }
   }
 }
 require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_one_place.json"),JSON.stringify([...rows.values()]));
 console.log(ref.reduce((n,r)=>n+r.n*32,0),"schedules");
