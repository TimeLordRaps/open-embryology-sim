"use strict";
const assert=require("node:assert/strict");
const {audit,profile}=require("../src/visit_penalty_audit");
const row={batch:{seed:1},issued:22,week:26,metric:"Example",mask:1,
 gains:{original:-1e-10,growthOnly:0,noiseOnly:-2,stress:1},minimum:-2};
assert.throws(()=>profile([row,row]),/Duplicate/);
assert.throws(()=>profile([{...row,minimum:0}]),/Invalid/);
assert.throws(()=>profile([{...row,gains:{...row.gains,stress:null}}]),/Invalid/);
assert.deepEqual(profile([row]).overall.scenarioCounts,{original:0,growthOnly:0,noiseOnly:1,stress:0});
const r=audit();
assert.equal(r.multiplier,.5);
assert.equal(r.flagged.length,6);
assert.deepEqual(r.confirmed,["26/38/Abdominal Circumference"]);
assert.equal(r.newlyRecurring.length,2);
for(const [p,n,active,growth,noise] of [[r.initial,35,125,12,3],[r.replication,32,122,10,6]]){
 assert.equal(p.overall.tasks,300);
 assert.equal(p.overall.active,active);
 assert.equal(p.failures.length,n);
 assert.equal(p.overall.worst,p.failures[0].minimum);
 assert.deepEqual(p.overall.scenarioCounts,{original:1,growthOnly:growth,noiseOnly:noise,stress:n});
 assert.equal(Object.values(p.targets).reduce((sum,t)=>sum+t.negative,0),n);
 assert.ok(p.failures.every(f=>f.gains.stress < -1e-10 && f.mask!==0 && f.multiplier===r.multiplier));
}
console.log("Recurrence and scenario checks passed");
