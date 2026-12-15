"use strict";
const assert=require("node:assert/strict");
const {timedPlan,rankBudget}=require("../src/observation_budget");
const {failureWeights}=require("../src/observation_probability");
const {delaySummary,duplicateWeights}=require("../src/observation_redundancy");
const budgets=require("../fixtures/observation_budget.json");
const prior=require("../fixtures/observation_probability.json");
const weights=failureWeights(.1,.2,.5);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
assert.equal(budgets.length,28);
for(const g of budgets){
 const {states}=prior.find(x=>x.expanded===g.expanded&&x.sharing===g.sharing&&x.delay===g.delay);
 for(const [lag,layer] of Object.entries(g.scores)){
   assert.equal(Object.keys(layer).length,81);
   for(const [n,size] of [1,5,11,15,16].entries()){
     const all=rankBudget(layer,weights,.5,n);
     assert.equal(all.length,size);
     assert.ok(all.every(x=>x.count<=n&&x.success>=0&&x.success<=1+1e-10));
   }
   for(const copy of [0,.5,1]){
     const all=rankBudget(layer,weights,copy,4);
     for(const x of all){
       if(copy===1||x.mask===0||(+lag===0&&[3,12,15].includes(x.mask))){
         const expected=delaySummary(states,duplicateWeights(weights,copy===1?0:x.mask,copy));
         near(x.success,expected.success);near(x.mean,expected.mean);
       }
     }
   }
 }
}
const rows=require("../src/observation_outage").interleaveSites(require("../src/observation_replay").study());
const config={expanded:true,delay:12,sharing:false};
for(const lag of [0,6,18]){
 const t=83+lag;
 const p=timedPlan(rows,{intake:16,period:0},config,15,15,lag);
 const a=rows.findIndex((r,i)=>i>=70&&r.site===19);
 assert.equal(p.processed[a],t);
 assert.equal(p.arrivals[a],t);
 const link=timedPlan(rows,{intake:16,period:0},config,12,4,lag);
 assert.equal(link.processed[a],83);
 assert.equal(link.arrivals[a],t);
 assert.equal(link.arrivals[a+1],191);
}
assert.throws(()=>rankBudget({},weights,0,5));
assert.throws(()=>timedPlan(rows,{intake:8},config,1,2,0));
console.log("Placement counts, probability equivalence and secondary activation passed");
