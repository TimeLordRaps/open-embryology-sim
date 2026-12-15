"use strict";
const assert=require("node:assert/strict");
const {visits,simulate}=require("./allocation_attendance");
const policies=["any","block","named","hold"];
function designations(plan,lists){
 const {every,days}=plan;
 return lists.map((list,i)=>{
   const primary=Array(120/every).fill(null);
   const block=d=>Math.floor((d-1)/every);
   for(const v of list){
     const k=block(v.planned),old=primary[k];
     if(v.cohort!==i)throw Error("Wrong cohort");
     if(v.index===0&&(!old||days[i].includes(v.planned)||(!days[i].includes(old.planned)&&v.planned<old.planned)))primary[k]=v;
   }
   return primary;
 });
}
function candidates(plan,lists,assigned=designations(plan,lists)){
 const block=d=>Math.floor((d-1)/plan.every);
 return lists.map((list,i)=>{
   const primary=assigned[i];
   const actual=Array.from({length:120},()=>[]);
   for(const v of list)if(v.day!==null){
     const k=block(v.day);
     actual[v.day-1].push({visit:v,named:primary[k]===v,block:block(v.planned)===k,hold:primary[k]===v||v.day>=(primary[k]?.planned??0)});
   }
   for(const a of actual)a.sort((a,b)=>b.named-a.named||b.block-a.block||a.visit.planned-b.visit.planned||a.visit.index-b.visit.index);
   return actual;
 });
}
function evaluate(plan,people,rule){
 if(!policies.includes(rule))throw RangeError("Invalid eligibility");
 const read=d=>people.map(c=>+(c[d-1].length>0&&(rule==="any"||c[d-1][0][rule])));
 const {fixed,live,limit}=simulate(plan,read);
 const early=simulate(plan,read,true).live;
 const named=a=>a.reduce((s,ids,i)=>s+ids.filter(k=>people[k][i][0].named).length,0);
 return [...[fixed,live,early,limit].map(a=>a.flat().length),named(fixed),named(live),named(early)];
}
function build(){
 const rows=[];
 for(const site of require("../fixtures/allocation_irregular.json")){
   const plans=site.rows.filter(r=>r.mode==="end"&&r.policy==="match"&&r.direction==="fall");
   for(const kind of Object.keys(site.counts))for(const rate of [0,20,40])for(const shock of (rate?["individual","shared","cancel"]:["individual"])){
     const cases=plans.filter(r=>r.kind===kind).map(plan=>({plan,trials:[]}));
     for(let trial=0;trial<(rate?12:1);trial++){
       const lists=visits(site.counts[kind],site.id,rate,trial,shock);
       for(const {plan,trials} of cases){
         const people=candidates(plan,lists);
         trials.push(policies.map(k=>evaluate(plan,people,k)));
       }
     }
     for(const {plan:{cap,reserve,every},trials} of cases)
       rows.push({id:site.id,kind,rate,shock,cap,reserve,every,trials});
   }
 }
 const old=require("../fixtures/allocation_attendance.json");
 assert.deepEqual(rows.map(r=>({...r,trials:r.trials.map(t=>t[0].slice(0,4))})),old.map(({planned,...r})=>r));
 return rows;
}
module.exports={designations,candidates,evaluate,build};
if(require.main===module)require("node:fs").writeFileSync(require("node:path").join(__dirname,"allocation_eligibility.json"),JSON.stringify(build()));
