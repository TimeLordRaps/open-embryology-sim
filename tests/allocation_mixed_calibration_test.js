"use strict";
const assert=require("node:assert/strict");
const {ratio,scale,threshold,train,evaluate}=require("../src/allocation_mixed_calibration");
const {fits,rows}=require("../fixtures/allocation_mixed_calibration.json");
const holdout=require("../fixtures/allocation_access_holdout.json").rows;
const m={mean:4,low:2,high:8};
assert.equal(ratio(m,1),1.5);
assert.equal(ratio(m,10),1.5);
assert.deepEqual(scale(m,1.5),{mean:4,low:1,high:10});
assert.equal(threshold([3,7,9,1,4,8,6,5,2]),8);
assert.throws(()=>threshold([1,2,3]));
assert.throws(()=>scale(m,NaN));
assert.equal(rows.length,1080);
assert.equal(new Set(rows.map(r=>[r.pattern,r.factor,r.j,r.cohort,r.access].join("/"))).size,1080);
for(const r of rows){
 const h=holdout.find(x=>x.cohort===r.cohort&&x.pattern===r.pattern&&x.factor===r.factor&&x.j===r.j);
 const values=h.selective[r.access]??h[r.access==="matchedLate"?"late":"missing"][0];
 for(const phase of [0,1]){
   const g=r.groups.find(x=>x.phase===phase&&x.rule==="wide");
   assert.equal(g?.base.covered??0,values[phase]);
   assert.equal(g?.n??0,h.n[phase]);
 }
 assert.equal(r.groups.reduce((n,g)=>n+g.n,0),120);
 for(const g of r.groups)for(const k of ["pooled","guard"]){
   const f=fits[[r.factor,r.j]][k];
   assert.ok(Math.abs(g[k].width-g.base.width*f)<1e-8);
   assert.ok(g[k].interval>=g[k].width-1e-8);
   assert.ok((g[k].covered-g.base.covered)*(f-1)>=0);
 }
}
console.log("2160 baseline counts and interval scaling checks passed");
assert.deepEqual(train(),fits);
assert.deepEqual(evaluate(fits,1),rows.filter(r=>r.cohort===1));
console.log("Training and first evaluation cohort reproduced");
