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
for(const bad of [{cost:0},{cost:1.2},{limit:501},{credits:4001},{credits:-1}]){
 assert.throws(()=>hospitalOrders(scores,73,500,{...config,...bad}),RangeError);
}
for(const [slots,credits,cost,limit] of [[0,500,3,100],[2000,0,5,500],[500,500,3,100],[2000,4000,5,500],
 [1999,4000,3,0],[2000,1801,3,500],[2000,4000,1,1],[17,41,5,2],[100,2,5,500]]){
 const orders=hospitalOrders(scores,73,slots,{credits,cost,limit});
 for(const p of Object.values(orders)){
   assert.equal(p.selected.length,new Set(p.selected).size);
   const counts=[0,0,0,0];
   for(const id of p.selected){
     assert.ok(id>=1&&id<=2000);
     counts[(id-1)%4]++;
   }
   assert.deepEqual(counts,p.counts);
   assert.ok(counts[0]<=limit);
   assert.equal(p.spent,counts[0]*(cost-1)+p.selected.length);
   assert.equal(p.spent+p.unusedCredits,credits);
   assert.equal(p.selected.length+p.unusedSlots,slots);
   assert.ok(p.unusedCredits>=0&&p.unusedSlots>=0);
   if(p.unusedSlots&&p.unusedCredits){
     assert.deepEqual(counts.slice(1),[500,500,500]);
     assert.ok(counts[0]===limit||p.unusedCredits<cost);
   }
 }
 assert.ok(Math.max(...orders.rounds.counts.slice(1))-Math.min(...orders.rounds.counts.slice(1))<=1);
}
const equal=hospitalOrders(scores,73,500,{credits:500,cost:1,limit:500});
const original=scanAllocation(scores,500,73);
assert.deepEqual(equal.lottery.selected,original.lottery);
assert.deepEqual(equal.ranked.selected,original.ranked);
assert.deepEqual(equal.perCredit.selected,original.ranked);
assert.deepEqual(equal.rounds.counts,[125,125,125,125]);
const data=scores.map((score,i)=>({score,present:[i,1,3],absent:[1000,3,9]}));
const policies=hospitalStudy(data,73,500,config).policies;
for(const policy of Object.values(policies)){
 const set=new Set(policy.selected);
 for(let k=0;k<=4;k++)for(let m=0;m<3;m++){
   const terms=data.flatMap((s,i)=>!k||i%4===k-1?[(set.has(i+1)?s.present:s.absent)[m]]:[]);
   close(policy.errors[k][m],terms.reduce((x,y)=>x+y)/terms.length);
 }
}
for(let batch=1;batch<=5;batch++){
 const r=jointModels({...base,...jointBatch(73,batch),transition,scanBudget:500,hospitals:config});
 const {perCredit,rounds,ranked}=r.capacity.hospitals.policies;
 for(const p of [perCredit,rounds,ranked]){
   for(let m=0;m<3;m++)close(p.errors[0][m],p.errors.slice(1).reduce((s,row)=>s+row[m],0)/4);
 }
 console.log(batch,[perCredit,rounds,ranked].map(p=>[p.selected.length,p.counts[0],p.errors[0][1].toFixed(3),p.errors[1][1].toFixed(3)]));
}
