"use strict";
const assert=require("node:assert/strict");
const {failureWeights,expectation}=require("../src/observation_probability");
const groups=require("../fixtures/observation_probability.json");
const prior=require("../fixtures/observation_resilience.json").results;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
for(const p of [0,.1,.25,.9,1])for(const l of [0,.05,.2,.5,1])for(const q of [0,.2,.5,.95,1]){
 const w=failureWeights(p,l,q);
 assert.ok(w.every(x=>x>=0));
 near(w.reduce((s,v)=>s+v,0),1);
 for(const [i,x] of [p,p,l,l].entries())
   near(w.reduce((s,v,m)=>s+((m&(1<<i))?v:0),0),x);
 near(w[15],(1-q)*p*p*l*l+q*Math.min(p,l));
 near(w[0],(1-q)*(1-p)**2*(1-l)**2+q*(1-Math.max(p,l)));
}
for(const bad of [-.1,1.1,NaN,Infinity])assert.throws(()=>failureWeights(.1,.2,bad));
assert.equal(groups.length,28);
for(const {expanded,sharing,delay,states} of groups){
 assert.equal(states.length,16);
 for(const [mask,failure] of Object.entries({0:"available",1:"processor19",3:"sharedProcessor",4:"link19",12:"sharedLink",15:"combined"})){
   const r=prior.find(x=>x.expanded===expanded&&x.sharing===sharing&&x.delay===delay&&x.failure===failure);
   assert.deepEqual(states[mask].late,r.outcomes.map(x=>x.late));
 }
 const unit=expectation(states,failureWeights(.5,.5,0));
 const all=states.flatMap(x=>x.late);
 near(unit.late,all.reduce((a,b)=>a+b,0)/all.length);
 near(unit.success,all.filter(x=>!x).length/all.length);
 near(unit.severe,all.filter(x=>x>=20).length/all.length);
}
assert.throws(()=>expectation(groups[0].states.slice(1),failureWeights(0,0,0)));
console.log("125 probability settings, 28 groups and 8064 previously scored outcomes matched");
