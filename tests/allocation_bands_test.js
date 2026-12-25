"use strict";
const assert=require("node:assert/strict");
const {fitBands,checkBands,ensemble}=require("../src/allocation_ensemble");
const {setup}=require("../src/cohort_calibration");
// Each column covers four of five, but different draws fail at each visit.
const visits=Array.from({length:2},()=>({metrics:Array.from({length:3},()=>({p10:-1,p90:1}))}));
const columns=[[[2,0,0,0,0],[0,0,3,0,0],[0,0,0,0,0]],
               [[0,2,0,0,0],[0,0,0,3,0],[0,0,0,0,0]]];
const bands=fitBands(visits,columns);
assert.deepEqual(bands.individual,[2,3,1]);
assert.equal(bands.joint,3);
const counts=checkBands(visits,columns);
assert.deepEqual(counts.perVisit,{all:1,byMetric:[3,3,5]});
assert.equal(counts.pathBand.all,5);
const frozen=JSON.stringify(visits);
columns[1][2][4]=4;
assert.equal(checkBands(visits,columns).jointBand.all,4);
assert.equal(JSON.stringify(visits),frozen);
const {report}=setup();
for(const {study} of report.schedules[0].results){
 const f=ensemble(study.inputs,study.weeks,study.example.revisions.at(-1),16384);
 const {coverage:c,checkSeed}=f.bands;
 assert.notEqual(f.seed,checkSeed);
 assert.ok(c.perVisit.all<=c.pathBand.all&&c.pathBand.all<=c.jointBand.all);
 for(const n of [...c.pathBand.byMetric,c.jointBand.all])assert.ok(Math.abs(n/c.count-.8)<.03);
 console.log(f.visits.length,c.perVisit.all,c.pathBand.all,c.jointBand.all,c.count);
}
