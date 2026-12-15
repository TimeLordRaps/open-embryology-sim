"use strict";
const assert=require("node:assert/strict");
const {source,rows}=require("../fixtures/allocation_access_holdout.json");
const {manifest}=require("../fixtures/allocation_cohort_replay.json");
const {freshManifest}=require("../src/allocation_access_holdout");
const {runMixed}=require("../src/allocation_mixed_growth");
assert.deepEqual(source,freshManifest());
assert.equal(source.length,1440);
const seeds=a=>a.flatMap(m=>[m.seed,m.noise]);
const old=new Set(seeds(manifest));
assert.equal(new Set(seeds(source)).size,2880);
assert.ok(seeds(source).every(x=>x>0&&!old.has(x)));
assert.equal(rows.length,216);
for(const r of rows){
 assert.equal(r.n[0]+r.n[1],r.pattern==="even"?24:12);
 for(const k of ["late","missing"]){
  assert.equal(r[k].length,100);
  for(const pair of [...r[k],r.selective[k],r.selective.standard]){
   assert.equal(pair.length,2);
   assert.ok(pair.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=r.n[i]));
  }
 }
}
const full=runMixed(1,true,null,source);
const metrics=[...new Set(full.map(x=>x.metric))];
for(const b of full){
 const r=rows.find(x=>x.cohort===1&&x.pattern===b.pattern&&x.factor===b.factor&&metrics[x.j]===b.metric);
 const values=r.selective[b.access]??r[b.access==="matchedLate"?"late":"missing"][0];
 for(const phase of [0,1]){
  const g=b.groups.find(x=>x.rule==="wide"&&x.phase===phase);
  assert.equal(r.n[phase],g?.n??0);
  assert.equal(values[phase],g?.scores.population.covered??0);
 }
}
console.log("Disjoint seeds, 216 rows and 180 phase counts against full intervals passed");
