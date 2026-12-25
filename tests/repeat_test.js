const assert=require("node:assert/strict");
const {repeatExperiment}=require("../src/repeat.js");
const {scenarios}=require("../src/velocity.js");
const history=[{week:12,observed:null},{week:18,observed:149},{week:24,observed:217},{week:32,observed:295}];
const original=structuredClone(history);
const close=(a,b)=>assert(Math.abs(a-b)<1e-9);
const head="Head Circumference";
// The limits are the user's pinned transcription of Sarris et al. 2012 (data/derived/sarris_limits.js).
const limits=require("../src/derived").loadDerived("sarris_limits.js");
const mid=repeatExperiment(head,history,"same",{24:1});
close(mid.rates[0].change,217*limits[head].same/100/6);
close(mid.rates[1].change,-217*limits[head].same/100/8);
assert.equal(mid.anchorShift,0);
for(const [metric,{same,different}] of Object.entries(limits)){
 for(const observer of ["same","different"]){
   const data=history.slice(0,3).concat({week:26,observed:null});
   const exp=repeatExperiment(metric,data,observer,{24:-0.75});
   close(exp.anchorShift,-217*0.75*(observer==="same"?same:different)/100);
   const alternate=structuredClone(data);
   alternate[2].observed+=exp.anchorShift;
   for(const rho of [-1,-0.5,0,0.5,1]){
     const rows=scenarios(metric,data,4,7,rho);
     const shifted=scenarios(metric,alternate,4,7,rho);
     assert.equal(rows.length,4);
     rows.forEach((row,i)=>{
       for(const k of ["center","low","high"])close(shifted[i][k]-row[k],exp.anchorShift);
     });
   }
 }
}
assert.deepEqual(history,original);
assert.equal(repeatExperiment(head,[history[0]],"same",{}).anchorShift,null);
for(const bad of [{12:0},{26:0},{38:1},{18:2},{24:NaN},{32:"1"}])
 assert.throws(()=>repeatExperiment(head,history,"same",bad));
assert.throws(()=>repeatExperiment(head,history,"unknown",{}));
assert.throws(()=>repeatExperiment(head,history.toReversed(),"same",{}));
console.log("Repeat readings, opposite adjacent effects, path translation and missingness passed");
