"use strict";
const assert=require("node:assert/strict");
const {localStaffStudy}=require("../src/local_staff");
const {hospitalStudy,hospitalOrders}=require("../src/joint_sites");
const samples=Array.from({length:2000},(_,i)=>({score:(i*13)%101,absent:[i%11,3,1],present:[2,i%7,1]}));
const config={credits:500,cost:3,limit:100,minimum:50};
const run=(shifts,rate,cap,c=config,slots=500)=>localStaffStudy(samples,73,slots,c,shifts,rate,cap);
for(const args of [[[0,1,0],1,0],[[0,1,2,-1],1,3],[[200,0,1,0],10,10],[[0,0,0,0],0,0],
 [[1,1,1,1],1.2,30],[[0,0,0,0],20,2001],[[1,2,2,2],2,-1]])assert.throws(()=>run(...args),RangeError);
const shifted=run([0,2,2,4],50,49);
assert.equal(shifted.limited.maximum,49);
assert.equal(shifted.limited.gap,1);
assert.equal(shifted.limited.plan,null);
assert.equal(run([0,2,2,4],50,50).limited.shared,50);
const scarce=run([6,0,1,1],50,50);
assert.equal(scarce.limited.plan.scans,250);
assert.equal(scarce.pooled.plan.scans,400);
let checked=0;
for(const shifts of [[0,0,0,0],[1,1,2,4],[0,2,2,4],[6,0,1,1],[0,0,0,8],[3,2,1,1],[50,50,50,50]]){
 for(const [slots,rate,cap,c] of [[500,50,49,config],[500,50,50,config],[500,50,2000,config],
  [2000,200,0,{...config,credits:4000,limit:500,minimum:500}],
  [500,25,31,{...config,minimum:0}],[500,80,175,{...config,credits:399,minimum:51}],
  [2000,12,20,{...config,minimum:0,credits:0}],[199,100,99,config]]){
   const r=run(shifts,rate,cap,c,slots);
   const direct=hospitalStudy(samples,73,r.staffed,c).policies.guaranteed;
   assert.deepEqual(r.pooled.plan?.counts,direct?.counts);
   const order=hospitalOrders(samples.map(x=>x.score),73,2000,{cost:c.cost,credits:4000,limit:500});
   for(const mode of [r.local,r.limited,r.pooled]){
     checked++;
     const feasible=n=>n<=c.limit&&4*n<=slots&&n*(c.cost+3)<=c.credits&&4*n<=r.total&&
        shifts.reduce((s,x)=>s+Math.max(0,n-rate*x),0)<=mode.cap;
     assert.equal(mode.maximum,Array.from({length:501},(_,i)=>i).filter(feasible).at(-1));
     if(!feasible(c.minimum)){assert.equal(mode.plan,null);continue;}
     const {counts,spent,scans,errors}=mode.plan;
     const balances=shifts.map(x=>x*rate);
     let shared=0;
     for(const t of mode.transfers){
       assert.notEqual(t.from,t.to);
       assert.ok(t.units>0&&t.units<=balances[t.from-1]-counts[t.from-1]);
       balances[t.from-1]-=t.units;
       balances[t.to-1]+=t.units;
       shared+=t.units;
     }
     assert.equal(shared,mode.shared);
     assert.ok(shared<=mode.cap);
     assert.deepEqual(balances.map((v,i)=>v-counts[i]),mode.spare);
     assert.ok(mode.spare.every(n=>n>=0));
     assert.equal(scans+mode.spare.reduce((a,b)=>a+b),r.total);
     assert.equal(spent,counts[0]*(c.cost-1)+scans);
     assert.ok(scans<=slots&&spent<=c.credits&&counts[0]<=c.limit);
     // Reconstruct incremental feasibility by summing local deficits afresh for each candidate.
     const selected=new Set(order.rounds.selected.slice(0,4*c.minimum));
     const used=Array(4).fill(c.minimum);
     for(const id of order.perCredit.selected){
       if(selected.has(id)||selected.size===slots)continue;
       const next=used.slice();
       next[(id-1)%4]++;
       if(next[0]>c.limit||next[0]*(c.cost-1)+selected.size+1>c.credits)continue;
       if(selected.size+1>r.total||next.reduce((sum,n,i)=>sum+Math.max(0,n-r.capacity[i]),0)>mode.cap)continue;
       used[(id-1)%4]++;
       selected.add(id);
     }
     assert.deepEqual(used,counts);
     for(let m=0;m<3;m++){
       const mean=samples.reduce((s,row,i)=>s+(selected.has(i+1)?row.present:row.absent)[m],0)/2000;
       assert.ok(Math.abs(mean-errors[0][m])<1e-10);
     }
   }
 }
}
console.log(checked,"local staffing scenarios, deficits, transfers, forecasts and pooled parity passed");
