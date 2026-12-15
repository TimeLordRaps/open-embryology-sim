"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies,retestTrial,jointExchanges}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
const report=sharedPregnancies({profiles:"varied",noise:3,step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,
 residual:.5,batch:1,scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,pairs:2,
 hospital:{capacity:6,backlog:6,other:3,closed:0},blood:{capacity:1,hold:2}});
// Construct a two-visit calendar to isolate repeated scanner errors.
const cases=report.people.map(p=>({name:p.name,due:5,gestationalDeadline:p.first+5}));
const dates=cases.map(()=>[[1,2,3],[4,5,5]]);
const interrupted=structuredClone(dates);
interrupted[2][1][1]=6;
const replay={cases,selection:{scanLag:0},scans:[{surge:null,releases:dates},{surge:0,releases:interrupted}],
 labs:[{pause:null,first:cases.map(()=>1)}]};
const scenario={surge:0,pause:null};
const candidates=[3,4].map(other=>({moves:[{person:2,index:4,donor:0,other}]}));
const trial={scenario,candidates,selected:1,constraint:{rule:"mean",maxIncrease:0}};
const steps=retestTrial(report,replay,trial);
let step;
do{step=steps.next();}while(!step.done);
const grid=step.value.scannerStress;
assert.equal(grid.length,35);
const schedules=[interrupted,...candidates.map(c=>jointExchanges(report,replay,scenario,c.moves).releases)];
const expected=grid.map(()=>[0,0]);
for(const i of [0,2]){
 const study=report.schedules[0].results[i].study;
 const sums=grid.map(()=>schedules.map(()=>[0,0,0]));
 const hits=grid.map(()=>schedules.map(()=>[0,0,0]));
 for(const [j,schedule] of schedules.entries())for(let batch=1;batch<=5;batch++){
   const reportWeeks=schedule[i].map(v=>v.map(w=>w>5?null:w+report.people[i].first));
   const sample=scannerStudy({...study.inputs,batch,block:1,reportWeeks});
   const rev=sample.example.revisions.findLast(r=>r.week<=cases[i].gestationalDeadline);
   grid.forEach((s,k)=>rev.metrics.forEach((m,index)=>{
     const rows=s.visit?m.growth.find(g=>g.after===study.weeks[s.visit-1]&&g.persistence===s.persistence).combined:m.stress;
     const outcome=rows.find(r=>r.correlation===s.correlation);
     sums[k][j][index]+=outcome.absolute/5;
     hits[k][j][index]+=outcome.covered;
     const interval=s.cases.find(c=>c.person===i).metrics[index].interval;
     const actual=interval[["original","access","selected"][j]];
     assert.equal(interval.paths,5*sample.count);
     assert.ok(Math.abs(actual.width-m.width)<1e-10);
     if(batch===5)assert.equal(actual.covered,hits[k][j][index]);
   }));
 }
 sums.forEach(([base,...plans],k)=>plans.forEach((values,j)=>{
   expected[k][j]=Math.max(expected[k][j],...values.map((x,m)=>x-base[m]));
 }));
}
grid.forEach((s,k)=>{
 assert.ok(Math.abs(s.access-expected[k][0])<1e-10);
 assert.ok(Math.abs(s.selected-expected[k][1])<1e-10);
 assert.equal(s.within,s.largest.change<=0);
});
const original=grid.filter(s=>!s.visit);
assert.deepEqual(original.map(s=>s.correlation),[0,.25,.5,.75,1]);
assert.ok(new Set(original.map(s=>s.selected.toFixed(6))).size>1);
console.log(original.map(s=>[s.correlation,s.access,s.selected]));
console.log("35 two-visit comparisons matched direct growth model runs");
