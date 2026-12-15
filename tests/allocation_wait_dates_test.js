"use strict";
const assert=require("node:assert/strict");
const {tally,dates}=require("../src/allocation_wait_dates");
const fixture=Array(9).fill(0);
for(const pair of [[10,2],[3,3],[2,7],[null,6],[6,null],[null,null],[5,6]])tally(fixture,...pair);
assert.deepEqual(fixture,[1,1,2,1,1,1,8,6,5]);
const events=dates([{day:4},{day:6,accepted:true}],()=>1);
assert.deepEqual(events.get(1),[4,6]);
const rows=require("../fixtures/allocation_interval.json");
const ref=require("../fixtures/allocation_contact_access.json");
assert.equal(rows.length,2016);
for(const d of [28,14,7]){
 const sums=[Array(9).fill(0),Array(9).fill(0)];
 rows.forEach((row,i)=>{
   const r=ref[i];
   assert.deepEqual(row.key,[r.kind,r.rate,r.shock,r.cap,r.reserve,r.every,r.id]);
   for(const [j,w] of row.waits[d].entries()){
     const cohorts=r.stats.both.oldest.filter((_,k)=>(k+1+r.id)%2===Math.floor(j/2));
     assert.equal(w.slice(0,6).reduce((a,b)=>a+b),cohorts.reduce((a,c)=>a+c.open,0));
     const matched=w[0]+w[1]+w[2];
     assert.equal(matched+w[4],cohorts.reduce((a,c)=>a+c[j%2?"recovered":"offered"],0));
     if(j%2)assert.equal(matched+w[3],row.counts[d][j]);
     assert(w[6]>=w[0]&&w[7]>=w[2]&&w[8]<=w[7]);
     const sum=sums[j%2];
     w.forEach((x,k)=>sum[k]=k===8?Math.max(sum[k],x):sum[k]+x);
   }
 });
 console.log(d,JSON.stringify(sums));
}
