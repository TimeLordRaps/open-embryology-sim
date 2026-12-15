const assert=require("node:assert/strict");
const {interval,velocityAt,compareScans,scenarios}=require("../src/velocity.js");
const head="Head Circumference";
const history=[{week:18,observed:149},{week:24,observed:217}];
const actual=compareScans(head,history)[0];
assert.equal(actual.reference.midpoint,21);
assert.equal(actual.rate,68/6);
assert.equal(actual.estimate,149+6*velocityAt(head,21)[0]);
assert.equal(compareScans(head,[history[0],{week:24,observed:123}])[0].estimate,actual.estimate);
assert.equal(interval(head,20,30),null);
assert.equal(interval(head,14,18).midpoint,16);
assert.equal(interval(head,36,40).midpoint,38);
assert.equal(interval(head,36,41),null);
assert.throws(()=>interval(head,18,18));
assert.throws(()=>velocityAt("missing",20));
assert.throws(()=>scenarios(head,history,0,3));
assert.deepEqual(scenarios(head,[{week:12,observed:null}],5,1),[]);
for(const metric of [head,"Abdominal Circumference","Femur Length"]){
 for(const spacing of [4,5,6]){
  const rows=scenarios(metric,history,spacing,1);
  assert.deepEqual(rows,scenarios(metric,history,spacing,1));
  assert.deepEqual(rows.filter(r=>r.week>30),scenarios(metric,[...history,{week:30,observed:null}],spacing,1));
  let variance=0,mean=217;
  for(const r of rows){
   const [v,s]=velocityAt(metric,r.week-spacing/2);
   mean+=v*spacing;
   variance+=(s*spacing)**2;
   assert(r.week<=40);
   assert.equal(r.center,mean);
   // Independent Gaussian increments imply analytic marginal quantiles.
   assert(Math.abs((r.high-mean)/Math.sqrt(variance)-1.2815515655)<0.16);
   assert(Math.abs((mean-r.low)/Math.sqrt(variance)-1.2815515655)<0.16);
  }
 }
}
console.log("Velocity bounds, replay isolation, missing scans and simulated quantiles passed");
for(const rho of [-1,-0.6,0,0.6,1]){
 const series=scenarios(head,history,4,17,rho);
 const baseline=scenarios(head,history,4,17);
 assert.deepEqual(series[0],baseline[0]);
 const scales=[];
 for(const [index,row] of series.entries()){
   assert.equal(row.center,baseline[index].center);
   scales.push(4*velocityAt(head,row.week-2)[1]);
   // Direct covariance sum, independent of the sequential simulation.
   let variance=0;
   scales.forEach((a,i)=>scales.forEach((b,j)=>variance+=a*b*rho**Math.abs(i-j)));
   assert(Math.abs((row.high-row.low)/Math.sqrt(variance)-2.563103131)<0.22);
 }
}
for(const invalid of [NaN,Infinity,-1.01,1.01,"0",null])assert.throws(()=>scenarios(head,history,4,1,invalid));
console.log("Correlation sensitivity matches analytic covariance within sampling tolerance");
