"use strict";
const assert=require("node:assert/strict");
const {schedule}=require("../src/allocation_shared_repeats");
const pair=x=>({noise:1,pair:[[0,0,0],[x,x,x]]});
const inputs=Array.from({length:12},()=>Array.from({length:120},()=>pair(1)));
assert.throws(()=>schedule(inputs,5,false,"end",0,true));
const ref=schedule(inputs,10,false,"responsive",2,true);
assert.deepEqual(ref.days[0].slice(0,3),[10,15,25]);
const changed=inputs.map((a,i)=>a.map((v,j)=>!i&&j===24?pair(5):v));
const other=schedule(changed,10,false,"responsive",2,true);
assert.deepEqual(other.days[0].slice(0,3),ref.days[0].slice(0,3));
assert.ok(other.days[0][3]<ref.days[0][3]);
const forbidden=inputs.map((a,i)=>a.map((v,j)=>ref.days[i].includes(j+1)?v:null));
assert.deepEqual(schedule(forbidden,10,false,"responsive",2,true),ref);
const rows=require("../fixtures/allocation_shared_repeats.json");
const prior=require("../fixtures/allocation_repeat_budget.json");
assert.equal(rows.length,1152);
let replay=0;
for(const r of rows){
 const {every,cap,mode,flex,direction,outage,id}=r;
 const load=Array(120).fill(0);
 assert.equal(r.results.length,12);
 for(const [i,c] of r.results.entries()){
   const blocks=new Set();
   for(const day of c.days){
     assert.ok(day>=1&&day<=120&&!(outage&&day>=61&&day<=80));
     blocks.add(Math.floor((day-1)/every));
     load[day-1]++;
   }
   assert.equal(blocks.size,c.days.length);
   const cut=49+(i+3*(id-19))%12;
   const second=c.days.filter(d=>d>cut)[1];
   assert.equal(c.wait,second<cut+60?second-cut:null);
   if(cap===12){
     const baseline=prior.find(p=>p.id===id).rows.filter(x=>x.every===every&&x.direction===direction&&x.outage===outage&&x.mode===mode&&x.cohort===i+1);
     assert.equal(baseline.length,3);
     assert.deepEqual(c.days,baseline[0].days);
     for(const k of ["interval","covered"])assert.ok(Math.abs(c[k]-baseline.reduce((s,x)=>s+x[k],0))<1e-7);
     replay++;
   }
 }
 assert.equal(Math.max(...load),r.peak);
 assert.ok(r.peak<=cap);
 if(flex)assert.equal(load.reduce((a,b)=>a+b),(outage?100:120)/every*Math.min(12,every*cap));
 else assert.equal(r.moved,0);
}
console.log(rows.length,"plans checked,",replay,"unconstrained cohort replays");
