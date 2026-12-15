"use strict";
const assert=require("node:assert/strict");
const {chargeLearning,repeatDisruption,fillIdle,caseOrder,balanceSamples,compareOrders,learnAfterRelease,scoreLearning}=require("../src/allocation_learning_queue");
const {simulate}=require("../src/allocation_queue");
const groups=require("../fixtures/allocation_capacity.json").groups.filter(g=>g.shift===5);
const html=require("node:fs").readFileSync("pages/allocation_queue.html","utf8");
const data=JSON.parse(html.split("const learning=").at(-1).split(";")[0]);
const settings={capacity:5,surge:4,budget:2,lag:1,mode:"separate",policy:"nearest",outage:1,notice:"surprise"};
const observed=new Set();
for(const scope of ["day","all"])for(let seed=1;seed<=32;seed++){
 const order=caseOrder(seed,scope);
 assert.deepEqual(order,caseOrder(seed,scope));
 assert.deepEqual([...order].sort((a,b)=>a-b),Array.from({length:120},(_,i)=>i));
 if(scope==="day")assert.ok(order.every((id,i)=>Math.floor(id/12)===Math.floor(i/12)));
 else assert.ok(order.some((id,i)=>Math.floor(id/12)!==Math.floor(i/12)));
 observed.add(order.join(","));
}
assert.equal(observed.size,64);
assert.throws(()=>caseOrder(0,"day"),RangeError);
function bookings(demand,change,first,start,length){
 const base=simulate(groups,{...settings,demand,outageDay:first})[0];
 const plan=repeatDisruption(base,5,start,length,change);
 return fillIdle(plan,chargeLearning(plan,5,8,"renew",null,1),8).bookings;
}
const example=bookings(3,-1,2,6,1),announced=Array(10).fill(1);
const schedules=[];
for(const d of [2,3,5])for(const change of [-2,0,2])for(const first of [2,3])
for(const start of [5,6,7,8,9,10])for(const length of [1,2,3,4])
 schedules.push(bookings(d,change,first,start,length));
assert.equal(schedules.length,432);
for(const factor of [1,2])for(const scope of ["day","all"]){
 const fits=data.map(row=>row.find(f=>f.shift===0&&f.factor===factor));
 const trials=compareOrders(fits,example,announced,scope);
 for(const t of trials){
   const indices=caseOrder(t.seed,scope);
   const balanced=balanceSamples(example,indices.map(i=>fits[i].template),announced);
   assert.deepEqual(balanced.map(b=>[b.day,b.release]),example.map(b=>[b.day,b.release]));
   for(const [key,sample] of [["fixed",example],["alternative",balanced]]){
     const replay=learnAfterRelease(indices.map(i=>fits[i]),sample);
     const restored=Array(120);
     indices.forEach((id,i)=>restored[id]=replay[i]);
     const score=scoreLearning(restored,fits.map(f=>f.errors));
     assert.equal(t[key].covered,score.covered);
     assert.ok(Math.abs(t[key].interval-score.interval)<1e-8);
   }
 }
 if(factor===2)console.log(scope,"example",["fixed","alternative"].map(k=>trials.reduce((s,t)=>s+t[k].interval,0)/11520),
   trials.filter(t=>t.delta<=-1e-9).length,trials.filter(t=>t.delta>=1e-9).length);
 const cache=new Map(),totals=Array(32).fill(0);
 let wins=0,losses=0;
 for(const b of schedules){
   const id=JSON.stringify(b);
   if(!cache.has(id))cache.set(id,compareOrders(fits,b,announced,scope));
   for(const t of cache.get(id)){
     totals[t.seed-1]+=t.delta/schedules.length;
     if(t.delta<=-1e-9)wins++;
     if(t.delta>=1e-9)losses++;
   }
 }
 console.log({factor,scope,distinct:cache.size,wins,losses,meanDelta:totals.reduce((a,b)=>a+b)/32,
   min:Math.min(...totals),max:Math.max(...totals),betterOrders:totals.filter(x=>x<=-1e-9).length});
}
