const assert=require("node:assert/strict");
const {startingExperiment}=require("../src/starting_spread");
const {velocityAt,scenarios}=require("../src/velocity");
const {measurements}=require("../src/growth");
const history=[{week:18,observed:149}];
let max=0,count=0;
for(const metric of measurements)for(const step of [4,5,6])for(const rho of [-1,-0.6,0,0.6,1]){
 const run=(s,h=history)=>startingExperiment(metric,h,step,17,rho,s).rows;
 const base=scenarios(metric,history,step,17,rho);
 assert.deepEqual(base,scenarios(metric,history,step,17,rho,0));
 const rows=run(5);
 assert.deepEqual(rows,run(5));
 assert.deepEqual(rows.filter(r=>r.week>24),run(5,[...history,{week:24,observed:null}]));
 assert.deepEqual(run(5,[{week:18,observed:null}]),[]);
 const scales=[];
 for(const [i,row] of rows.entries()){
   assert.equal(row.mean,base[i].center);
   assert.equal(row.originalWidth,base[i].high-base[i].low);
   scales.push(step*velocityAt(metric,row.week-step/2)[1]);
   let variance=0;
   scales.forEach((a,j)=>scales.forEach((b,k)=>variance+=a*b*rho**Math.abs(j-k)));
   const expected=2.563103131089201*Math.sqrt(variance+25);
   assert.ok(Math.abs(expected-row.expectedWidth)<1e-9);
   assert.ok(Math.abs(row.expectedOriginalWidth-2.563103131089201*Math.sqrt(variance))<1e-9);
   max=Math.max(max,Math.abs(row.simulatedWidth/expected-1));
   count++;
 }
}
assert.ok(max<0.1,max);
for(const bad of [NaN,Infinity,11,-1,"1",null])assert.throws(()=>startingExperiment(measurements[0],history,4,1,0,bad));
console.log({count,max});
