"use strict";
const assert=require("node:assert/strict");
const {jointModels,modelReplay}=require("../src/joint_models");
const {jointBatch,jointCohortData}=require("../src/joint_cohort");
const {interval}=require("../src/velocity");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,spread:3,noise:3,
 headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8,...jointBatch(73,1)};

const {scanAllocation,scanPriority}=require("../src/joint_models");
const {jointUpdate}=require("../src/joint_update");
const transition={after:26,persistence:.8};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+" differs from "+b);

const {hospitalOrders,hospitalStudy}=require("../src/joint_sites");
const scores=Array.from({length:2000},(_,i)=>(i*43)%71);
const config={credits:500,cost:3,limit:100};

for(const minimum of [null,-1,501,1.5,"50",NaN])
 assert.throws(()=>hospitalOrders(scores,73,500,{...config,minimum}),RangeError);
const samples=scores.map((score,i)=>({score,absent:[1,2,3],present:[0,1,i%2]}));
for(const [slots,credits,cost,limit] of [[0,0,1,0],[0,4000,5,500],[11,4000,5,500],[500,500,3,100],
 [2000,4000,5,500],[1000,399,1,500],[83,66,4,6],[1900,3000,2,10],[2000,4000,5,0]]){
 const settings={credits,cost,limit};
 const original=hospitalOrders(scores,73,slots,settings);
 const possible=Array.from({length:501},(_,i)=>i).filter(n=>4*n<=slots&&n<=limit&&n*cost+3*n<=credits);
 const max=possible.at(-1);
 for(const minimum of new Set([0,1,Math.floor(max/2),max,Math.min(500,max+1),500])){
   const {access,policies}=hospitalStudy(samples,73,slots,{...settings,minimum});
   const {guaranteed:g,...others}=policies;
   for(const [key,{errors,...order}] of Object.entries(others))assert.deepEqual(order,original[key]);
   assert.equal(access.maximum,max);
   assert.equal(access.feasible,possible.includes(minimum));
   assert.equal(!!g,access.feasible);
   assert.deepEqual(access.shortfall,{slots:Math.max(0,minimum*4-slots),credits:Math.max(0,minimum*(cost+3)-credits),
     hospitalOne:Math.max(0,minimum-limit)});
   if(!g)continue;
   if(!minimum)assert.deepEqual(g,policies.perCredit);
   const selected=new Set(g.selected);
   assert.equal(g.selected.length,selected.size);
   assert.ok(selected.size<=slots&&g.spent<=credits&&g.counts[0]<=limit);
   assert.equal(g.spent,selected.size+(cost-1)*g.counts[0]);
   assert.equal(g.unusedCredits,credits-g.spent);
   assert.equal(g.unusedSlots,slots-selected.size);
   const ranked=scanAllocation(scores,2000,73).ranked;
   for(let site=0;site<4;site++){
     const local=ranked.filter(id=>(id-1)%4===site);
     assert.ok(local.slice(0,minimum).every(id=>selected.has(id)));
     assert.equal(local.filter(id=>selected.has(id)).length,g.counts[site]);
     close(g.errors[site+1][0],1-g.counts[site]/500);
   }
   // Every feasible unreserved case must be taken in priority order.
   const rest=scanAllocation(scores,2000,73).lottery;
   const price=id=>(id-1)%4===0?cost:1;
   rest.sort((a,b)=>scores[b-1]/price(b)-scores[a-1]/price(a));
   const kept=new Set(g.selected.slice(0,4*minimum));
   let remaining=credits-minimum*(cost+3),localLimit=limit-minimum;
   for(const id of rest){
     if(kept.has(id)||kept.size===slots||price(id)>remaining)continue;
     if((id-1)%4===0){
       if(localLimit===0)continue;
       localLimit--;
     }
     kept.add(id);
     remaining-=price(id);
   }
   assert.deepEqual([...kept],g.selected);
 }
}
for(let batch=1;batch<=5;batch++){
 const {perCredit,guaranteed:g}=jointModels({...base,...jointBatch(73,batch),transition,scanBudget:500,
   hospitals:{...config,minimum:50}}).capacity.hospitals.policies;
 assert.equal(g.counts[0],50);
 assert.equal(g.selected.length,400);
 assert.equal(g.spent,500);
 console.log(batch,perCredit.selected.length,g.counts,[0,1].map(k=>g.errors[k].map((x,i)=>(x-perCredit.errors[k][i]).toFixed(4))));
}
