"use strict";
const assert=require("node:assert/strict");
const {replicateGaps,estimateGaps}=require("../src/observation_repeats");
const cases=require("../src/observation_replay").study();
assert.deepEqual(estimateGaps([[1,3],[-1,-3]]),{counts:[2,2],deviations:[1,3],paired:2,fraction:.6});
assert.equal(estimateGaps([[1,-3],[-1,3]]).fraction,-.6);
assert.deepEqual(estimateGaps([[1,null],[null,3]]),{counts:[1,1],deviations:[null,null],paired:0,fraction:null});
for(const rows of [[],[[1,2]],[[1,2],[1,2]]])assert.equal(estimateGaps(rows).fraction,null);
for(const row of [[NaN,0],[1],[undefined,0],[1,Infinity]])assert.throws(()=>estimateGaps([row]));
assert.throws(()=>replicateGaps([cases[0],cases[0]],0,3,0));
const gaps=replicateGaps(cases,0,3,0);
assert.deepEqual(replicateGaps(cases.map(c=>({...c,offers:null})).reverse(),0,3,0).reverse(),gaps);
assert.deepEqual(replicateGaps(cases,0,6,0),gaps.map(row=>row.map(x=>2*x)));
for(const noise of [3,6])for(const share of [0,.5,.9]){
 const fractions=[],full=[];
 for(let seed=1;seed<=200;seed++){
   const data=replicateGaps(cases,0,noise,share,seed);
   full.push(estimateGaps(data));
   const subset=estimateGaps(data.map(([a,b],i)=>[cases[i].offers.same?.accepted?a:null,b]));
   assert.equal(subset.paired,23);
   fractions.push(subset.fraction);
 }
 const mean=f=>full.reduce((sum,x)=>sum+f(x),0)/full.length;
 for(const i of [0,1])assert.ok(Math.abs(mean(x=>x.deviations[i])/noise-1)<.02);
 assert.ok(Math.abs(mean(x=>x.fraction)-share)<.02);
 fractions.sort((a,b)=>a-b);
 console.log({noise,share,fullMean:mean(x=>x.fraction),keepPlaceRanks10and190:[fractions[9],fractions[189]]});
}
