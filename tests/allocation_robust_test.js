"use strict";
const assert=require("node:assert/strict");
const {ensemble}=require("../src/allocation_ensemble");
const {report}=require("../src/cohort_calibration").setup();
const results=[];
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),16384);
 const {robust,withheld,stresses,joint}=f.bands;
 assert.equal(robust.scale,Math.max(...robust.fits.map(r=>r.joint)));
 assert.deepEqual(robust.fits.map(r=>r.id),stresses.map(s=>s.id));
 assert.ok(!robust.fits.some(r=>r.id===withheld.id));
 assert.ok(robust.scale>=joint);
 for(const visit of f.visits)for(const m of visit.metrics){
   const [lo,hi]=m.robustBand,[a,b]=m.jointBand;
   assert.ok(lo<=a&&hi>=b);
   assert.ok(Math.abs((hi-lo)/(b-a)-robust.widthRatio)<1e-10);
   assert.ok(Math.abs(lo+hi-a-b)<1e-9);
 }
 for(const {coverage:c} of [...stresses,withheld]){
   assert.ok(c.robustBand.all>=c.jointBand.all);
   assert.equal(c.firstExit.robustBand.reduce((a,b)=>a+b,0)+c.robustBand.all,c.count);
 }
 const rate=(s,key)=>100*s.coverage[key].all/f.count;
 const variable=stresses.find(s=>s.id==="variable");
 results.push({width:100*(robust.widthRatio-1),original:rate(variable,"jointBand"),
   widened:rate(variable,"robustBand"),worst:Math.min(...stresses.map(s=>rate(s,"robustBand"))),
   combined:rate(withheld,"robustBand"),limiting:robust.limiting.join(",")});
}
console.table(results);
