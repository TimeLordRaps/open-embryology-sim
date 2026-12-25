"use strict";
const assert=require("node:assert/strict");
const {study}=require("../src/observation_replay");
const {bloodWave,bloodAt}=require("../src/observation_blood");
const rows=study();
const never=()=>assert.fail("Read an unreleased measurement");
assert.throws(()=>bloodWave([rows[0],rows[0]],24,2,8,24));
let tests=0;
for(const week of [24,32])for(const opening of [0,2,20])for(const depot of [0,8,40])for(const dispatch of [0,24,72]){
 const wave=bloodWave(rows,week,opening,depot,dispatch);
 const reverse=bloodWave([...rows].reverse(),week,opening,depot,dispatch).reverse();
 const start=(week-18)*7;
 for(const [i,entry] of wave.entries()){
   tests++;
   const review=t=>bloodAt(entry,start+Math.floor(t/24),t%24,t<release?never:undefined);
   const job=entry.supply.rows.find(x=>x.caseNumber===entry.number);
   const release=job.start===null?Infinity:job.start+entry.job.hours;
   if(week===32)assert.equal(bloodAt(entry,97,23,never).status,"Not collected");
   if(release===Infinity)assert.equal(bloodAt(entry,120,23,never).status,"No pack");
   else {
     assert.equal(review(release-1).observed,null);
     assert.equal(review(release).observed,week===24?114:116);
   }
   assert.deepEqual(bloodAt(entry,120,23),bloodAt(reverse[i],120,23));
   if(opening===0&&depot===0)assert.equal(release,Infinity);
   if(opening===20)assert(Number.isFinite(release));
 }
}
console.log(tests,"case and supply combinations passed");
const {caseReading,pairedChange}=require("../src/observation_blood");
const pairs=new Set(),deltas=new Set();
for(const c of rows){
 const values=[24,32].map(w=>caseReading(c,w,"case"));
 assert.deepEqual(values,[24,32].map(w=>caseReading({...c,offers:{}},w,"case")));
 assert.deepEqual([24,32].map(w=>caseReading(c,w,"shared")),[114,116]);
 pairs.add(values.join("/"));
 deltas.add(values[1]-values[0]);
 for(const bound of [0,1,3,5]){
   const result=pairedChange(...values,bound);
   const extremes=[];
   for(const a of [-bound,bound])for(const b of [-bound,bound])extremes.push(values[1]+a-(values[0]+b));
   assert.equal(result.low,Math.min(...extremes));
   assert.equal(result.high,Math.max(...extremes));
 }
}
assert(pairs.size>1&&deltas.size>1);
assert.equal(pairedChange(null,116,3),null);
assert.equal(pairedChange(114,null,3),null);
assert.throws(()=>pairedChange(114,116,-1));
assert.throws(()=>caseReading({},24,"case"));
console.log(pairs.size,"distinct fictional pairs,",deltas.size,"different changes");
