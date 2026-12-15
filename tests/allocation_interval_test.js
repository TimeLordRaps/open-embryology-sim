"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const live=Array.from({length:120},()=>[1]);
const entries=Array.from({length:20},(_,i)=>({planned:1+Math.floor(i/12),cohort:i%12+1,arrival:null,closed:null,status:"cancelled"}));
const run=w=>standby({live,entries},{id:19,cap:1,reserve:false},0,1,1,1,undefined,"oldest",null,w);
for(const interval of [7,14,28]){
 const days=run(interval===7?true:interval).log.map(x=>x.day);
 assert.deepEqual(days,Array.from({length:Math.floor(120/interval)},(_,i)=>(i+1)*interval));
}
assert.throws(()=>run(-1),RangeError);
assert.equal(run(false).log.length,0);
console.log("Full calendars and invalid interval passed");
const data=require("../fixtures/allocation_interval.json");
const groups=new Map();
for(const r of data){
 const k=JSON.stringify(r.key.slice(0,6));
 if(!groups.has(k))groups.set(k,[]);
 groups.get(k).push(r);
}
assert.equal(groups.size,504);
const qualified=new Set();
for(const d of [28,14,7]){
 let gains=0,timelyLost=0,returnsLost=0,newSettings=0,used=0;
 for(const [k,rows] of groups){
   assert.equal(new Set(rows.map(r=>r.key[6])).size,4);
   const sums=[0,0,0,0];
   let safe=true;
   for(const r of rows){
     const v=r.counts[d];
     assert(v[4]<=r.n*Math.floor(120/d));
     used+=v[4];timelyLost+=v[5];returnsLost+=v[6];
     if(v[5]||v[6])safe=false;
     sums.forEach((_,i)=>sums[i]+=v[i]-r.counts[0][i]);
   }
   if(safe&&sums.every(x=>x>0)){
     gains++;
     if(!qualified.has(k))newSettings++;
     qualified.add(k);
   }
 }
 console.log(d,{gains,timelyLost,returnsLost,newSettings,used});
}
