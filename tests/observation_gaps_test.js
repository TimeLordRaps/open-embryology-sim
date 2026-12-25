"use strict";
const assert=require("node:assert/strict");
const {study,modes}=require("../src/observation_replay");
const {bloodWave,bloodAt}=require("../src/observation_blood");
const {observationGaps}=require("../src/observation_gaps");
const rows=study(),waves=[24,32].map(w=>bloodWave(rows,w,2,8,24));
const unavailable={observed:null,status:"No pack"};
const fixture={offers:{same:{accepted:true,day:60}}};
const example=(day,hour)=>observationGaps(fixture,"same",day,hour,3,"14",[unavailable,unavailable]);
assert.deepEqual(example(42,0).reports.map(r=>r.status),["Awaiting return","Not due","No pack","Not due"]);
assert.equal(example(62,23).reports[0].wait,503);
assert.equal(example(63,0).reports[0].status,"Available");
assert.equal(example(120,0).reports[0].wait,504);
assert.equal(example(97,23).reports[1].status,"Pending");
assert.equal(example(98,0).reports[1].status,"Available");
assert.throws(()=>observationGaps(fixture,"same",42,0,0,"0",[{observed:1,release:1},unavailable]));
let n=0;
for(const [day,hour] of [[42,0],[42,23],[83,23],[84,0],[97,23],[98,0],[120,0]]){
 const counts=modes.map(()=>[0,0,0,0]);
 rows.forEach((c,i)=>{
   const blood=waves.map(w=>bloodAt(w[i],day,hour));
   modes.forEach((m,j)=>{
     const o=c.offers[m];
     const result=observationGaps(c,m,day,hour,0,"0",blood);
     const missingScan=!(o?.accepted&&o.day<=day);
     const missingBlood=blood[0].observed===null||(day>=98&&blood[1].observed===null);
     assert.equal(result.scanGap,missingScan);
     assert.equal(result.bloodGap,missingBlood);
     counts[j][Number(missingScan)+2*Number(missingBlood)]++;
     assert.equal(result.reports.filter(x=>x.due).length,2+Number(day>=84)+Number(day>=98));
     if(o&&o.day>day)assert.deepEqual(result,observationGaps({offers:{}},m,day,hour,0,"0",blood));
     n++;
   });
 });
 if(day===120)console.log(counts);
}
console.log(n,"case, queue and clock checks passed");
