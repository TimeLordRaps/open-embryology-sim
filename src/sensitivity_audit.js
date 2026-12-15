"use strict";
// Keep one queue order and one review per case. Summarize batches separately.
// Measurements from a path are related, so do not pool their counts.
const assert=require("node:assert/strict");
const {sharedPregnancies}=require("./shared_pregnancies");
const settings={step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,
 hospital:{capacity:6,backlog:6,other:3,closed:0}};
const grid=process.argv.includes("--grid");
const results=[];
for(const batch of [2,3,4,5]){
 const run=sharedPregnancies({...settings,batch});
 const schedule=run.schedules.find(s=>s.reverse&&!s.interleave);
 for(const {name,study} of schedule.results){
   const review=study.example.revisions.at(-1);
   for(const metric of review.metrics){
     const scenarios=metric.growth.flatMap(branch=>branch.combined.map(reference=>({
       visit:study.weeks.indexOf(branch.after)+1,persistence:branch.persistence,
       correlation:reference.correlation,reference
     })));
     assert.equal(scenarios.length,30);
     const selected=grid?scenarios:[
       {world:"matched",reference:metric},
       {world:"changed",reference:scenarios.find(r=>r.visit===1&&r.persistence===-.8&&r.correlation===0).reference}
     ];
     for(const {reference,...scenario} of selected){
       const {within,beyond}=grid?reference.groups:metric.sensitivity[scenario.world];
       assert.equal(within.count+beyond.count,study.count);
       assert.equal(within.covered+beyond.covered,reference.covered);
       const sum=within.count*within.absolute+beyond.count*beyond.absolute;
       assert.ok(Math.abs(sum/study.count-reference.absolute)<1e-8);
       const gap=within.count&&beyond.count?beyond.absolute-within.absolute:null;
       const missRateGap=gap===null?null:within.covered/within.count-beyond.covered/beyond.count;
       results.push({batch,name,week:review.week,metric:metric.metric,...scenario,within,beyond,gap,missRateGap});
     }
   }
 }
}
if(process.argv.includes("--json"))console.log(JSON.stringify({settings,results},null,2));
else if(grid){
 const bySetting=new Map();
 for(const r of results){
   const key=JSON.stringify([r.name,r.week,r.metric,r.visit,r.persistence,r.correlation]);
   if(!bySetting.has(key))bySetting.set(key,[]);
   bySetting.get(key).push(r);
 }
 assert.equal(bySetting.size,180);
 const repeatCounts=[0,0,0,0,0];
 let incomplete=0;
 for(const rows of bySetting.values()){
   assert.deepEqual(rows.map(r=>r.batch),[2,3,4,5]);
   if(rows.some(r=>r.gap===null)){incomplete++;continue;}
   repeatCounts[rows.filter(r=>r.gap<0&&r.missRateGap<0).length]++;
 }
 console.log("Settings with both measures reversed in zero through four batches",repeatCounts,
   "incomplete settings",incomplete);
 for(const visit of [1,2])for(const persistence of [-.8,0,.8]){
   const all=results.filter(r=>r.visit===visit&&r.persistence===persistence);
   assert.equal(all.length,120);
   const valid=all.filter(r=>r.gap!==null);
   const reversed=valid.filter(r=>r.gap<0&&r.missRateGap<0);
   const contradictory=valid.filter(r=>r.gap*r.missRateGap<0);
   console.log({visit,persistence,compared:valid.length,empty:all.length-valid.length,
     higherError:valid.filter(r=>r.gap>0).length,higherMissRate:valid.filter(r=>r.missRateGap>0).length,
     bothReversed:reversed.length,oppositeDirections:contradictory.length});
 }
}
else for(const world of ["matched","changed"]){
 const rows=results.filter(r=>r.world===world);
 const gaps=rows.map(r=>r.gap).filter(Number.isFinite);
 console.log(world,"larger error in higher group",gaps.filter(x=>x>0).length,"of",gaps.length,
   "empty comparisons",rows.length-gaps.length,"range in millimetres",Math.min(...gaps),Math.max(...gaps));
}
