"use strict";
const assert=require("node:assert/strict");
const {ensemble}=require("../src/allocation_ensemble");
const {report}=require("../src/cohort_calibration").setup();
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),16384);
 const {robust,interactions:t,stresses,withheld}=f.bands;
 const fitted=[...stresses,...t.pairs],all=[...fitted,...t.excluded];
 assert.equal(new Set(all.map(s=>[s.persistence,s.spread,s.shift].join())).size,18);
 assert.deepEqual(t.fits.map(r=>r.id),fitted.map(s=>s.id));
 assert.equal(t.scale,Math.max(...t.fits.map(r=>r.joint)));
 assert.equal(t.widthRatio,t.scale/robust.scale);
 assert.equal(t.excluded.length,4);
 assert.deepEqual(withheld,t.excluded.find(s=>s.id==="combined"));
 for(const s of all){
   const changes=Number(s.persistence!==study.inputs.persistence)+Number(s.spread!==1)+Number(s.shift!==0);
   assert.equal(changes===3,t.excluded.includes(s));
   assert.equal(changes===2,t.pairs.includes(s));
   assert.equal(t.fits.some(r=>r.id===s.id),changes<3);
   const c=s.coverage;
   assert.ok(c.pairBand.all>=c.robustBand.all);
   assert.equal(c.firstExit.pairBand.reduce((a,b)=>a+b,0)+c.pairBand.all,f.count);
 }
 for(const visit of f.visits)for(const m of visit.metrics){
   const [lo,hi]=m.pairBand,[a,b]=m.robustBand;
   assert.ok(lo<=a&&hi>=b);
   assert.ok(Math.abs((hi-lo)/(b-a)-t.widthRatio)<1e-10);
 }
 const worst=(rows,key)=>Math.min(...rows.map(s=>s.coverage[key].all))/f.count;
 console.log(t.limiting,t.widthRatio,worst(fitted,"pairBand"),worst(t.excluded,"robustBand"),worst(t.excluded,"pairBand"),withheld.coverage.pairBand.all/f.count);
}
