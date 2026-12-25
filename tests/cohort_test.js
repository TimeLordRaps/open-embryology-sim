const assert=require("node:assert/strict");
const {forecastCohort}=require("../src/cohort");
const {measurements}=require("../src/growth");
const {interval}=require("../src/velocity");
const opts={metric:measurements[0],count:2048,seed:42,assumed:5,actual:8,persistence:0.7,late:false};
const d=forecastCohort(opts);
assert.deepEqual(d,forecastCohort(opts));
assert.ok(d.experiment.combined.coverage<0.7);
assert.deepEqual(d.noiseOnly,forecastCohort({...opts,persistence:0}).experiment);
assert.deepEqual(d.correlationOnly,forecastCohort({...opts,actual:5}).experiment);
assert.ok(d.matched.difference<0&&d.correlationOnly.difference>0);
for(const metric of measurements){
 for(const late of [true,false]){
   const s=forecastCohort({...opts,count:8192,metric,late,actual:5,persistence:0});
   assert.deepEqual(s.matched,s.experiment);
   // Independent propagation of scan and growth variances.
   const q=(a,b)=>((b-a)*interval(metric,a,b).spread)**2;
   const posterior=v=>25*v/(v+25);
   const after24=posterior(25+q(18,24));
   const remaining=q(28,32)+(late?q(24,28):0);
   for(const key of ["combined","latest"]){
     const start=key==="latest"?25:late?after24:posterior(after24+q(24,28));
     const sd=Math.sqrt(start+remaining+25);
     const m=s.matched[key];
     assert.ok(Math.abs(m.width-2*1.2815515655446004*sd)<1e-8);
     assert.ok(Math.abs(m.absolute/sd-Math.sqrt(2/Math.PI))<0.035);
     assert.ok(Math.abs(m.coverage-0.8)<0.025);
   }
   assert.deepEqual(s.matched.example.score.estimate.inputs,late?[18,24]:[18,24,28]);
 }
}
const zero=forecastCohort({...opts,assumed:0});
assert.equal(zero.experiment.tied,opts.count);
assert.equal(zero.experiment.standardError,0);
const small={...opts,count:128,late:true};
const sample=forecastCohort(small);
const deltas=[];
for(let i=1;i<=128;i++){
 const {score,scans}=forecastCohort(small,i).experiment.example;
 const error=key=>Math.abs(scans[3].observed-score.estimate[key].mean);
 deltas.push(error("combined")-error("latest"));
}
const mean=deltas.reduce((a,b)=>a+b,0)/128;
assert.equal(mean,sample.experiment.difference);
assert.equal(deltas.filter(x=>x<0).length,sample.experiment.better);
const se=Math.sqrt(deltas.reduce((n,x)=>n+(x-mean)**2,0)/(127*128));
assert.ok(Math.abs(se-sample.experiment.standardError)<1e-10);
for(const bad of [{actual:NaN},{late:1},{assumed:11},{count:127},{seed:-1},{persistence:1.1},{metric:"other"}])
 assert.throws(()=>forecastCohort({...opts,...bad}),RangeError);
console.log("Matched coverage, analytic errors, late scans and reconstructed paired differences passed");
