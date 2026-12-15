"use strict";
const assert=require("node:assert/strict");
const {replicate}=require("../src/allocation_cohort_replay");
const data=require("../fixtures/allocation_cohort_replay.json");
const previous=new Set(require("../fixtures/allocation_capacity.json").groups.flatMap(g=>g.rows.map(r=>r.seed)));
const streams=new Set();
for(const [k,c] of data.manifest.entries()){
 assert.equal(c.block,Math.floor(k/40)+1);
 assert.equal(c.batch,Math.floor(k/8)%5+1);
 assert.equal(c.i,k%8);
 const digest=require("node:crypto").createHash("sha256").update("recovery-replay-v1/"+c.block+"/"+c.batch+"/"+c.i).digest();
 assert.equal(c.seed,digest.readUInt32LE(0));
 assert.equal(c.noise,(digest.readUInt32LE(4)+Math.imul(c.i+16,0x27d4eb2d))>>>0);
 for(const x of [c.seed,c.noise,(c.seed^0x74ac392f)>>>0,(c.seed^0xd1593cab)>>>0]){
   assert.ok(!previous.has(x)&&!streams.has(x));
   streams.add(x);
 }
}
assert.equal(streams.size,5760);
for(const r of data.results)for(const t of r.trials){
 assert.equal(t.n,155520);
 assert.ok(t.covered.every(x=>Number.isInteger(x)&&x>=0&&x<=t.n));
 assert.ok(t.scores.every(x=>Number.isFinite(x)&&x>0));
}
const first=replicate(1);
assert.deepEqual(first.manifest,data.manifest.slice(0,120));
assert.deepEqual(first.weights,data.weights);
assert.deepEqual(first.results,data.results.filter(r=>r.cohort===1));
console.log("5760 seed identities checked and first cohort reproduced");
