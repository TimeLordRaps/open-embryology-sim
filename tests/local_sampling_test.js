const assert=require("node:assert/strict");
const {sectionPlan,labelProfiles}=require("../src/local_sampling");
let cases=0;
for(let n=1;n<=32;n++)for(let k=1;k<=n;k++){
 const profile=Uint32Array.from({length:n},(_,i)=>i===0?3:i%5?0:i);
 const total=profile.reduce((a,b)=>a+b);
 const estimates=[];
 for(let offset=0;offset<n;offset++){
   const plan=sectionPlan(profile,k,offset);
   const indices=Array.from({length:k},(_,j)=>Math.floor(j*n/k+offset)%n);
   assert.deepEqual(plan.indices,indices);
   assert.equal(new Set(plan.indices).size,k);
   const estimate=indices.reduce((s,i)=>s+profile[i],0)*n/k;
   assert.equal(plan.estimate,estimate);
   estimates.push(estimate);
   cases++;
 }
 const stats=sectionPlan(profile,k,0);
 assert.equal(stats.misses,estimates.filter(x=>!x).length);
 assert.ok(Math.abs(stats.meanAbsolutePercent-estimates.reduce((s,x)=>s+100*Math.abs(x/total-1),0)/n)<1e-9);
}
assert.throws(()=>sectionPlan([0,0],1,0));
assert.throws(()=>sectionPlan([1],2,0));
assert.deepEqual(labelProfiles([0,1,0,1,0,1],[3,2,1],1).map(x=>[...x]),[[1,1,1],[1,2],[3]]);
console.log("PASS",cases,"cyclic plans");
