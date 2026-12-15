"use strict";
const assert=require("node:assert/strict");
const {audit}=require("../src/cohort_calibration");
const result=audit();
assert.ok(result.reservedScanSlotsPerWeek>0);
for(const [i,s] of result.scenarios.entries()){
 assert.equal(s.summary.readings,[27,22,10][i]);
 assert.equal(s.summary.comparisons,240);
 assert.equal(s.groups[0].count,[0,0,4][i]);
 assert.equal(s.groups.reduce((n,g)=>n+g.count,0),8);
 assert.equal(s.groups[0].summary===null,i!==2);
 for(const [j,c] of s.cases.entries()){
   if(i===2)c.reportWeeks.flat().forEach((w,k)=>{
     if(w!==null)assert.equal(w,result.scenarios[1].cases[j].reportWeeks.flat()[k]+2);
   });
   for(const m of c.metrics){
     assert.deepEqual(m.blocks.map(b=>b.block),[12,13]);
     for(const b of m.blocks)for(const r of b.rows){
       assert.equal(r.paths,10000);
       assert.ok(r.buffered.width>=r.shared.width && r.buffered.covered>=r.shared.covered);
     }
   }
 }
 const rows=s.cases.flatMap(c=>c.metrics.flatMap(m=>m.blocks.flatMap(b=>b.rows)));
 for(const key of ["shared","buffered"]){
   assert.equal(s.summary[key].minimum,Math.min(...rows.map(r=>r[key].covered))/10000);
   assert.equal(s.summary[key].below,rows.filter(r=>r[key].covered<8000).length);
 }
 console.log(s.name,s.summary.buffered,s.groups.map(g=>[g.access,g.count,g.summary?.buffered.meanWidth]));
}
