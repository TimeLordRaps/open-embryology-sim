"use strict";
const assert=require("node:assert/strict");
const {attendance,simulate,build}=require("../src/allocation_attendance");
const {reserved}=require("../src/allocation_staggered");
const data=require("../fixtures/allocation_attendance.json");
assert.equal(data.length,2016);
assert.deepEqual(data,build());
let n=0;
for(const x of data)for(const [f,l,e,m] of x.trials){
 assert.ok(f<=x.planned&&f<=l&&f<=e&&l<=m&&e<=m&&m<=1440/x.every);
 if(!x.rate)assert.deepEqual([f,l,e,m],Array(4).fill(x.planned));
 n++;
}
for(const site of require("../fixtures/allocation_irregular.json")){
 for(const plan of site.rows.filter(r=>r.direction==="fall"&&r.mode==="end"&&r.policy==="match")){
   const actual=attendance(site.counts[plan.kind],site.id,40,0);
   actual.forEach(c=>assert.ok(c.every(x=>x>=0)&&c.reduce((a,b)=>a+b)===120));
   for(const early of [false,true]){
     let calls=0;
     const read=d=>actual.map(c=>c[d-1]);
     const {live}=simulate(plan,d=>{assert.equal(d,++calls);return read(d);},early);
     assert.equal(calls,120);
     const altered=simulate(plan,d=>d<=57?read(d):Array(12).fill(0),early);
     assert.deepEqual(live.slice(0,57),altered.live.slice(0,57));
     const seen=new Set();
     live.forEach((ids,d)=>{
       assert.ok(ids.length+reserved(d+1,plan.reserve)<=plan.cap);
       for(const i of ids){
         const key=i+"/"+Math.floor(d/plan.every);
         assert.ok(actual[i][d]>0&&!seen.has(key));
         seen.add(key);
         if(!early)assert.ok(!plan.days[i].some(v=>v>d+1&&v<=plan.every*(Math.floor(d/plan.every)+1)));
       }
     });
   }
 }
}
console.log(n,"paired trials, exact replay, availability, capacity, prefix and duplicate checks passed");
for(const site of require("../fixtures/allocation_irregular.json")){
 const c=site.counts.cluster;
 const shared=attendance(c,site.id,20,0,"shared");
 assert.ok(shared.every(x=>x.join()===shared[0].join()));
 for(const rate of [20,40])for(const a of attendance(c,site.id,rate,0,"cancel"))assert.equal(a.reduce((s,v)=>s+v),120*(1-rate/100));
}
for(const kind of ["independent","cluster"])for(const shock of ["individual","shared","cancel"]){
 const rate=20;
 const a=data.filter(r=>r.shock===shock&&r.kind===kind&&r.rate===rate&&r.cap===2&&r.reserve&&r.every===10).flatMap(x=>x.trials);
 console.log(kind,shock,...[0,1,2,3].map(i=>(a.reduce((s,t)=>s+t[i],0)/a.length).toFixed(2)));
}
