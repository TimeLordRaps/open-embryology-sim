"use strict";
const assert=require("node:assert/strict");
const {assignments,runMixed}=require("../src/allocation_mixed_growth");
const {sequential}=require("../src/allocation_growth_mixture");
const models=[-2,-1,0,1,2].map(mean=>({mean,variance:1}));
const forbidden=()=>{throw Error("Read unavailable report")};
const input=Array.from({length:5},(_,i)=>({models,release:i===0?2:i===1?8:null,noise:1,read:i?forbidden:()=>2}));
const a=sequential(input,"population");
const b=sequential(input.map((r,i)=>i?r:{...r,read:()=>-2}),"population");
assert.deepEqual(a.slice(0,2),b.slice(0,2));
assert.notDeepEqual(a[2].weights,b[2].weights);
const likelihood=models.map(m=>Math.exp(-((m.mean-2)**2)/4));
const sum=likelihood.reduce((a,b)=>a+b);
a[2].weights.forEach((w,i)=>assert.ok(Math.abs(w-(1+likelihood[i]/sum)/6)<1e-12));
assert.deepEqual(a[4],a[2]);
const rows=require("../fixtures/allocation_mixed_growth.json");
assert.equal(rows.length,216);
const counts=ids=>[0,1,2,3,4].map(i=>ids.filter(j=>i===j).length);
for(let cohort=1;cohort<=12;cohort++){
 assert.deepEqual(counts(assignments(cohort,"even")),[24,24,24,24,24]);
 assert.deepEqual(counts(assignments(cohort,"majority")),[72,12,12,12,12]);
 const drift=assignments(cohort,"change");
 assert.deepEqual(counts(drift.slice(0,60)),[36,6,6,6,6]);
 assert.deepEqual(counts(drift.slice(60)),[6,36,6,6,6]);
}
for(const r of rows){
 for(const phase of [0,1])assert.equal(r.groups.filter(g=>g.phase===phase).reduce((s,g)=>s+g.n,0),60);
 for(const c of r.checkpoints){
   for(const w of [c.shared,c.population])assert.ok(Math.abs(w.reduce((s,v)=>s+v)-1)<1e-10);
   assert.ok(c.population.every(w=>w>=1/(5+c.used)-1e-12));
   if(!c.used)assert.deepEqual(c.shared,c.population);
 }
 for(const g of r.groups)for(const s of Object.values(g.scores)){
   assert.ok(s.covered>=0&&s.covered<=g.n&&s.interval>=s.width-1e-8&&s.width>0);
 }
}
assert.deepEqual(runMixed(1),rows.filter(r=>r.cohort===1));
console.log("Mixed assignments, release gates, fractional update and first cohort replay passed");
const access=require("../fixtures/allocation_mixed_access.json");
const {schedules}=require("../src/allocation_mixed_growth");
assert.deepEqual(access.filter(x=>x.access==="standard").map(({access,...r})=>r),rows);
assert.equal(access.length,1080);
for(let i=0;i<access.length;i+=5){
 const chunk=access.slice(i,i+5);
 assert.deepEqual(chunk.map(r=>r.access),["standard","late","missing","matchedLate","matchedMissing"]);
 for(const r of chunk){
   assert.deepEqual(r.groups.map(({scores,...g})=>[g,scores.fixed,scores.equal]),chunk[0].groups.map(({scores,...g})=>[g,scores.fixed,scores.equal]));
 }
 for(let j=0;j<5;j++){
   const [base,late,missing,control,removed]=chunk.map(r=>r.checkpoints[j].used);
   assert.equal(missing,removed);
   assert.ok(base>=late&&late>=missing&&base>=control&&control>=removed);
 }
}
const fake=Array.from({length:120},(_,i)=>({release:30+i,models,noise:1,read:()=>0}));
const set=schedules(fake,assignments(1,"even"),1);
assert.notDeepEqual(set.missing,set.matchedMissing);
for(const [name,list] of Object.entries(set)){
 const forecasts=sequential(list,"population");
 forecasts.forEach((f,i)=>assert.equal(f.used,list.filter(x=>x.release!==null&&x.release<=i).length));
 if(name==="standard")continue;
 const changed=list.filter((r,i)=>r.release!==fake[i].release);
 assert.equal(changed.length,24);
 list.forEach((r,i)=>{
   if(r!==fake[i])assert.equal(r.release,name.toLowerCase().includes("late")?i+51:null);
 });
}
assert.deepEqual(runMixed(1,true),access.filter(r=>r.cohort===1));
console.log("Access controls, fixed forecasts, report counts and paired replay passed");
