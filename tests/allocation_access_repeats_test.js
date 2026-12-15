"use strict";
const assert=require("node:assert/strict");
const rows=require("../fixtures/allocation_access_repeats.json"),base=require("../fixtures/allocation_mixed_access.json");
const metrics=[...new Set(base.map(r=>r.metric))];
assert.equal(rows.length,216);
assert.equal(new Set(rows.map(r=>[r.cohort,r.pattern,r.factor,r.j].join("/"))).size,216);
for(const r of rows)for(const [key,access] of [["late","matchedLate"],["missing","matchedMissing"]]){
 const b=base.find(x=>x.cohort===r.cohort&&x.pattern===r.pattern&&x.factor===r.factor&&x.metric===metrics[r.j]&&x.access===access);
 assert.equal(r[key].length,100);
 for(const phase of [0,1]){
   const g=b.groups.find(x=>x.phase===phase&&x.rule==="wide");
   const hits=r[key].map(pair=>pair[phase]);
   assert.equal(hits[0],g?.scores.population.covered??0);
   assert.ok(hits.every(x=>Number.isInteger(x)&&x>=0&&x<=(g?.n??0)));
 }
}
assert.ok(rows.some(r=>new Set(r.late.map(String)).size>1));
console.log("864 original shuffle phase counts matched and repeated ranges passed");
assert.deepEqual(require("../src/allocation_access_repeats").repeatAccess(1,3),rows.filter(r=>r.cohort===1).map(r=>({...r,late:r.late.slice(0,3),missing:r.missing.slice(0,3)})));
console.log("First three shuffles reproduced in cohort one");
