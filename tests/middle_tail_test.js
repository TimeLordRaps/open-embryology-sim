"use strict";
const assert=require("node:assert/strict");
const {middleTailSites}=require("../src/middle_tail");
const seen=[];
const intervals=[[0,1],[.2,.22],[.8,.9],[.7,.98]];
const sample=middleTailSites(5,new Set([5]),face=>{
 seen.push(face);
 const [low,high]=intervals[face-1];
 return {low,high};
},5,1);
assert.deepEqual(seen,[1,2,3,4]);
assert.deepEqual(sample.sites.map(x=>x.face),[2,3]);
assert.equal(sample.screened,4);
const flat=()=>({low:.5,high:.5});
assert.equal(middleTailSites(1,new Set(),flat).sites.length,1);
assert.equal(middleTailSites(1,new Set([1]),flat).sites.length,0);
for(const bad of [NaN,Infinity,-1,1.2,.6])
 assert.throws(()=>middleTailSites(1,new Set(),()=>({low:bad,high:.5})),RangeError);
const record=require("../fixtures/middle_tail.json"),base=require("../fixtures/middle_exception_panel.json");
const rows=[...record.exceptions,...record.remaining];
const exclude=new Set(base.training);
for(let n=256;n<=base.total;n+=512)exclude.add(n);
const sampled=new Set();
middleTailSites(base.total,exclude,n=>{sampled.add(n);return flat()});
assert.equal(sampled.size,record.screened);
assert.equal(new Set(rows.map(r=>r.face)).size,24);
for(const row of rows){
 assert(sampled.has(row.face));
 const outside=[];
 for(const [name,r] of Object.entries(row.cases)){
   assert.equal(r.status,"WITHIN_TARGET");
   const b=base.bounds[name];
   if(r.high<b.low||r.low>b.high)outside.push(name);
 }
 assert.deepEqual(outside.sort(),row.outside.slice().sort());
 assert.equal(record.exceptions.includes(row),outside.length>0);
}
console.log(record.exceptions.length, "exceptions",rows.length,"refined",record.screened,"screened");
console.log(record.exceptions.sort((a,b)=>a.cases.table.high-b.cases.table.high)[0]);
