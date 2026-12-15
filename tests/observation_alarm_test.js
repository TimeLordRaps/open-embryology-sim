"use strict";
const assert=require("node:assert/strict");
const {monitor,replayAlarm}=require("../src/observation_alarm");
const {build}=require("../src/observation_shift");
const {seeds,records,size,onset,scenarios}=require("../fixtures/observation_alarm.json");
assert.throws(()=>monitor(0));
assert.throws(()=>monitor(4)(NaN));
for(const sign of [-1,1]){
 const update=monitor(4);
 for(let i=0;i<7;i++)assert.equal(update(10*sign).first,null);
 const first=update(10*sign).first;
 assert.deepEqual(first,{count:8,channel:sign===1?"positive":"negative"});
 assert.equal(update(-100*sign).first,first);
}
const alternating=monitor(4);
assert.equal([20,-20,20,-20].map(alternating).at(-1).first.channel,"magnitude");
const row={base:0,fresh:0,carry:0,same:{first:true,forecast:{mean:0}}};
const data=Array(20).fill(row);
const run=(rows,limit)=>replayAlarm(rows,"same","all",scenarios.positive,5,4,limit);
assert.equal(run(data,11).status,"pending");
assert.equal(run(data,12).delay,8);
assert.equal(run(data,20).position,12);
assert.equal(run([{...row,base:50},...data.slice(1)]).status,"early");
const unavailable={...row,same:{first:true,forecast:null}};
assert.equal(run(data.map((x,i)=>i>=4?unavailable:x)).status,"unobserved");
assert.equal(run(data.map((x,i)=>i===6?unavailable:x)).position,13);
const hidden=data.slice();Object.defineProperty(hidden,12,{get(){throw Error("future read")}});
assert.deepEqual(run(hidden,12),run(data,12));
assert.equal(records.length,1800);
assert.equal(new Set(records.map(x=>[x.seed,x.mode,x.threshold,x.name].join("/"))).size,1800);
const {rows}=build([seeds[0]]);
for(const {seed,mode,threshold,name,...stored} of records){
 assert.equal(stored.missing,0);
 if(seed===seeds[0]){
   const {trace,...actual}=replayAlarm(rows,mode,"all",scenarios[name],onset,threshold);
   assert.deepEqual(actual,stored);
 }
 if(stored.status==="detected")assert.equal(stored.delay,stored.position-onset+1);
}
assert.equal(size,211);
for(const threshold of [4,6,8])for(const name of Object.keys(scenarios)){
 const group=records.filter(x=>x.name===name&&x.threshold===threshold&&x.mode==="same");
 assert.equal(group.length,40);
 const delays=group.filter(x=>x.delay!==null).map(x=>x.delay).sort((a,b)=>a-b);
 const n=delays.length;
 const median=n?(delays[Math.floor((n-1)/2)]+delays[Math.floor(n/2)])/2:null;
 console.log(threshold,name,group.filter(x=>["false","early"].includes(x.status)).length,n,median);
}
