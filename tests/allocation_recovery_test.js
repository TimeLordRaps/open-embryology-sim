"use strict";
const assert=require("node:assert/strict");
const {reviewProjection}=require("../src/allocation_recovery");
const {groups}=require("../fixtures/allocation_capacity.json");
const html=require("node:fs").readFileSync("pages/allocation_queue.html","utf8");
const records=JSON.parse(html.split("const projections=").at(-1).split(";")[0]);
assert.equal(records.length,groups.length);
let count=0;
for(const [i,group] of groups.entries())for(const [j,row] of group.rows.entries()){
 const r=records[i][j];
 assert.equal(r.seed,row.seed);
 for(const mode of ["separate","shared"]){
   const guarded=new Proxy(r,{get(target,k){
     if(k==="separate"||k==="shared")throw Error("Read unavailable projection");
     return target[k];
   }});
   const c={day:4,booked:true,release:6};
   assert.equal(reviewProjection(guarded,c,mode,5).alternative,null);
   assert.equal(reviewProjection(guarded,{day:4,booked:false},mode,10).alternative,null);
   const fit=reviewProjection(r,c,mode,6);
   assert.equal(fit.alternative,r[mode]);
   assert.equal(fit.original,r.original);
   assert.ok(fit.original.length>0);
   assert.equal(fit.alternative.length,fit.original.length);
   fit.original.forEach((v,k)=>{
     const other=fit.alternative[k];
     assert.ok(v.week>r.week&&v.week<=40);
     assert.equal(other.week,v.week);
     assert.equal(v.updated.length,3);
     assert.deepEqual(other.updated.map(x=>x.metric),v.updated.map(x=>x.metric));
     for(const m of [...v.updated,...other.updated]){
       assert.ok([m.low,m.mean,m.high].every(Number.isFinite));
       assert.ok(m.low<=m.mean&&m.mean<=m.high);
     }
   });
   count++;
 }
}
assert.throws(()=>reviewProjection({}, {booked:true,day:4,release:null},"shared",5));
console.log(count,"embedded projection pairs matched case seeds, interval order and release gates");
const {followupProjection}=require("../src/allocation_recovery");
let matched=0,narrower=0;
for(const r of records.flat()){
 const hidden=new Proxy(r,{get(t,k){
   if(k==="later")throw Error("Premature follow-up access");
   return t[k];
 }});
 const c={day:3,booked:true,release:8};
 for(const lag of [null,2]){
   const u=followupProjection(hidden,c,"shared",1,lag);
   assert.equal(u.after,null);
   assert.equal(u.readings,undefined);
   assert.equal(u.status,lag===null?"Missing":"Pending");
 }
 for(const mode of ["separate","shared"]){
   const u=followupProjection(r,c,mode,2,2);
   assert.equal(u.status,"Available");
   assert.equal(u.readings.length,3);
   assert.ok(u.readings.every(Number.isFinite));
   for(const key of ["original","alternative"]){
     const before=u.before[key].filter(v=>v.week>r.visit);
     assert.ok(before.length);
     assert.deepEqual(u.after[key].map(v=>v.week),before.map(v=>v.week));
     u.after[key].forEach((v,i)=>v.updated.forEach((m,j)=>{
       const prev=before[i].updated[j];
       assert.equal(m.metric,prev.metric);
       assert.ok([m.mean,m.low,m.high].every(Number.isFinite)&&m.low<=m.mean&&m.high>=m.mean);
       if(mode==="separate"&&key==="original"){
         matched++;
         if(m.high-m.low<prev.high-prev.low)narrower++;
       }
     }));
   }
   const missing=followupProjection(r,{day:3,booked:false},mode,6,0);
   assert.equal(missing.after.alternative,null);
   assert.deepEqual(missing.after.original,u.after.original);
 }
}
console.log({matched,narrower});
{
 const {scoreReading}=require("../src/allocation_recovery_scores");
 const interval={low:1,mean:3,high:5};
 for(const y of [1,5])assert.equal(scoreReading(interval,y).covered,1);
 for(const y of [-1,7])assert.equal(scoreReading(interval,y).interval,24);
 assert.throws(()=>scoreReading(interval,NaN),RangeError);
 const scores=JSON.parse(html.split("const scores=").at(-1).split(";")[0]);
 const report=require("../src/cohort_calibration").setup().report;
 const profiles=Object.fromEntries(["earlier","later"].map(k=>[k,require("../src/allocation_staffing").profileReport(report,k)]));
 const truth=new Map(),expected=new Map();
 for(const [i,g] of groups.entries())for(const [j,row] of g.rows.entries()){
   const study=profiles[g.profile].schedules[0].results[j].study;
   const id=[g.block,g.batch,j].join("/");
   if(!truth.has(id)){
     const path=require("../src/joint_growth").jointGrowth({...study.inputs,seed:row.seed,now:study.inputs.anchor.week});
     truth.set(id,new Map(path.linked.map((w,k)=>[w.week,path.paths[0][k]])));
   }
   const r=records[i][j];
   for(const fit of ["original","separate","shared"])for(const v of r.later[fit]){
     assert.ok(v.week>study.weeks[2]);
     const previous=r[fit].find(x=>x.week===v.week);
     for(const [m,b] of v.updated.entries()){
       const a=previous.updated[m],y=truth.get(id).get(v.week)[m];
       const key=JSON.stringify([g.shift,fit,v.week,b.metric]);
       if(!expected.has(key))expected.set(key,[]);
       expected.get(key).push({before:a,after:b,y});
     }
   }
 }
 let pairs=0;
 for(const bin of scores){
   const key=JSON.stringify([bin.shift,bin.fit,bin.week,bin.metric]);
   const rows=expected.get(key);
   assert.equal(rows.length,bin.n);
   assert.equal(rows.filter(r=>Math.abs(r.before.mean-r.y)<Math.abs(r.after.mean-r.y)).length,bin.worse);
   for(const stage of ["before","after"]){
     let width=0,error=0,covered=0,penalty=0;
     for(const r of rows){
       const {mean,low,high}=r[stage];
       width+=high-low;
       error+=Math.abs(mean-r.y);
       if(r.y<low)penalty+=low-r.y;
       else if(r.y>high)penalty+=r.y-high;
       else covered++;
     }
     assert.equal(bin[stage].covered,covered);
     assert.equal(bin[stage].absolute,error);
     assert.equal(bin[stage].width,width);
     assert.ok(Math.abs(bin[stage].interval-width-10*penalty)<1e-8);
   }
   expected.delete(key);
   pairs+=rows.length;
 }
 assert.equal(expected.size,0);
 console.log(pairs,"matched outcome pairs checked in",scores.length,"groups");
}
