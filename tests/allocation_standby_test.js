"use strict";
const assert=require("node:assert/strict");
const {standby}=require("../src/allocation_standby");
const plan={id:19,cap:1,reserve:false};
const request=(cohort,planned,arrival)=>({cohort,planned,arrival,closed:null,opens:planned,status:arrival===null?"cancelled":"capacity"});
const input={live:Array.from({length:120},()=>[]),entries:[request(1,5,null),request(2,6,8),request(3,10,1),request(4,120,null)]};
input.live[5]=[0];
const run=(delay,attempts,show,draw)=>standby(input,plan,0,delay,attempts,show,draw);
const a=run(1,2,.5,(site,t,r,attempt)=>attempt?0:1);
assert.deepEqual(a.log.map(x=>x.day),[7,8,9,10,11,12]);
assert.equal(a.totals.recovered,3);
assert.equal(a.totals.late,1);
assert.equal(a.totals.missed,3);
assert.equal(new Set(a.log.filter(x=>x.accepted).map(x=>x.cohort)).size,3);
assert.ok(a.load.every(x=>x<=1));
assert.equal(run(1,1,.5,()=>1).totals.exhausted,3);
assert.equal(run(7,1,1).log[0].day,12);
assert.equal(standby({...input,live:input.live.map(()=>[1])},plan,0,1,1,1).totals.waiting,3);
assert.throws(()=>run(0,1,1));
const changed=standby({...input,entries:[...input.entries,request(5,60,72)]},plan,0,1,2,.5,(s,t,r,i)=>i?0:1);
assert.deepEqual(changed.log.filter(x=>x.day<=71),a.log);
const rows=require("../fixtures/allocation_standby.json"),old=require("../fixtures/allocation_repeat_ledger.json");
assert.equal(rows.length,old.length);
let n=0;
for(const [i,row] of rows.entries()){
 const ref=old[i];
 for(const k of ["id","kind","rate","shock","cap","reserve","every"])assert.equal(row[k],ref[k]);
 assert.equal(row.n,ref.trials.length);
 assert.equal(row.totals.length,24);
 for(const [j,s] of row.totals.entries()){
   const expected=ref.trials.map(t=>t[Math.floor(j/6)]).reduce((v,t)=>v+t.cancelled+t.early+t.capacity,0);
   assert.equal(s.open,expected);
   assert.equal(s.open,s.recovered+s.exhausted+s.waiting+s.late);
   assert.equal(s.offers,s.missed+s.recovered);
   if(j%3===2)assert.equal(s.missed,0);
   assert.ok(s.days>=s.recovered*(j%6>=3?7:1));
   n+=row.n;
 }
}
console.log(n,"policy runs reconciled, timing, capacity, retries, identity and horizon passed");
const list=rows.filter(x=>x.kind==="independent"&&x.cap===2&&x.every===10&&x.rate===20&&x.reserve&&x.shock==="individual");
for(let j=18;j<24;j++)console.log(j,...["open","offers","recovered","late","waiting","exhausted"].map(f=>(list.reduce((s,r)=>s+r.totals[j][f],0)/48).toFixed(2)));
