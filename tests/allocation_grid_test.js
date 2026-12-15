"use strict";
const assert=require("node:assert/strict");
const {interval}=require("../src/velocity");
const {ensemble}=require("../src/allocation_ensemble");
const {report}=require("../src/cohort_calibration").setup();
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),16384);
 const {grid,interactions,stresses}=f.bands;
 const fixed=[...stresses,...interactions.pairs,...interactions.excluded];
 assert.deepEqual(grid.fits.map(r=>r.id),fixed.map(r=>r.id));
 assert.equal(grid.fits.length,18);
 assert.equal(grid.scale,Math.max(...grid.fits.map(r=>r.joint)));
 assert.equal(grid.switches.length,4);
 for(const s of grid.switches){
   assert.ok(!grid.fits.some(r=>r.id===s.id));
   assert.equal(s.switchAfterWeek,f.visits[0].week);
   const before=fixed.find(v=>v.id===s.before);
   assert.ok(fixed.some(v=>v.id===s.after.id));
   for(const [i,path] of s.paths.entries()){
     assert.deepEqual(path[0],before.paths[i][0]);
     assert.notDeepEqual(path[1],before.paths[i][1]);
   }
   // Only the shift changes here. The previously accumulated size difference
   // must persist while the future rate shocks stay paired.
   if(s.id==="reverseShift"){
     const offsets=[0,0,0];
     f.visits.forEach((v,k)=>v.metrics.forEach((m,j)=>{
       const step=study.inputs.step;
       if(k)offsets[j]+=step*interval(m.metric,v.week-step,v.week).spread;
       s.paths.forEach((path,i)=>assert.ok(Math.abs(path[k][j]-before.paths[i][k][j]-offsets[j])<1e-9));
     }));
   }
   assert.equal(s.coverage.firstExit.gridBand[0],before.coverage.firstExit.gridBand[0]);
 }
 for(const v of f.visits)for(const m of v.metrics){
   const [a,b]=m.pairBand,[lo,hi]=m.gridBand;
   assert.ok(lo<=a&&hi>=b);
   assert.ok(Math.abs((hi-lo)/(b-a)-grid.widthRatio)<1e-10);
 }
 for(const {coverage:c} of [...fixed,...grid.switches]){
   assert.ok(c.gridBand.all>=c.pairBand.all);
   assert.equal(c.gridBand.all+c.firstExit.gridBand.reduce((a,b)=>a+b),f.count);
 }
 const min=(rows,key)=>Math.min(...rows.map(s=>s.coverage[key].all))/f.count;
 console.log(grid.widthRatio,min(fixed,"gridBand"),min(grid.switches,"pairBand"),min(grid.switches,"gridBand"),grid.switches.map(s=>s.coverage.gridBand.all));
}
