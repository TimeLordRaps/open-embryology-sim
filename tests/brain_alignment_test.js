"use strict";
const assert=require("node:assert/strict");
const {compareBrainMasks,centreBrainMasks}=require("../src/brain_compare");
function mask(xs){
 const m=new Uint8Array(135*189*155);
 for(const x of xs)m[x]=6;
 return m;
}
function trial(xs,ys){
 const a=mask(xs),b=mask(ys);
 const raw=compareBrainMasks(a,b,6,.8);
 return [raw,centreBrainMasks(a,b,6,.8,raw)];
}
assert.equal(trial([0,134],[1,2])[1],null);
assert.equal(compareBrainMasks(mask([]),mask([1]),6,.8),null);
const [initial,worse]=trial([20,21,22,23],[20,21,22,63]);
assert.equal(initial.dice,.75);
assert.equal(worse.stats.dice,0);
const [half,aligned]=trial([5],[5,6]);
assert.equal(half.shift[0],1);
assert.equal(trial([5,6],[5])[0].shift[0],-1);
assert.equal(aligned.stats.dice,half.ceiling);
assert.equal(trial([12,13],[22,23])[1].stats.dice,1);
console.log("PASS clipping, empty selection, reduced overlap, ties, containment and exact translation");
