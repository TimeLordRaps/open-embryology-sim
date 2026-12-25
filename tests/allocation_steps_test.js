"use strict";
const assert=require("node:assert/strict");
const {search,forecast}=require("../src/allocation_steps");
const {setup}=require("../src/cohort_calibration");
const {replayDeadline}=require("../src/shared_pregnancies");
const {selection,scenario,baseline,results}=search();
assert.deepEqual(results.map(r=>r.both),[4,5,6,7]);
// Three recipients, three possible readings each. Nine donor slots in
// three groups. Remove all permutations exhausting a single donor.
assert.deepEqual(results.map(r=>r.tested),[1,3*3*9,3*9*8*9,(9*8*7-3*6)*27]);
const {report,data,paid}=setup();
const replay=replayDeadline(report,data,paid,selection);
for(const r of results){
 assert.equal(r.moves.length,r.both-4);
 assert.equal(r.cases.flatMap(c=>c.weeks).filter(w=>w!==null).length,10);
 const changes=[];
 for(const [i,c] of r.cases.entries()){
   const b=baseline[i];
   if(b.weeks.some(w=>w!==null))assert.ok(c.weeks.some(w=>w!==null));
   assert.equal(c.both,b.blood&&c.weeks.some(w=>w!==null));
   if(r.moves.some(m=>m.donor===i||m.person===i)){
     const direct=forecast(report,replay,scenario,r.moves,i);
     assert.deepEqual(c.metrics.map(({change,...rest})=>rest),direct);
   }
   c.metrics.forEach((m,j)=>changes.push(m.width/b.metrics[j].width-1));
 }
 assert.equal(r.worst,Math.max(0,...changes));
 console.log(r.both,r.tested,r.worst,r.moves,Math.min(...r.cases.flatMap(c=>c.metrics.map(m=>m.minimum))));
}
