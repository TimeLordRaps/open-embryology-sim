const assert=require("node:assert/strict");
const {access}=require("../src/trajectory");
const {scanReading}=require("../src/growth");
const {surgePlan}=require("../src/surge");
const {surgeProjection}=require("../src/surge_projection");
const required=access("Harbor",24).map(s=>s.name);
const input={cases:Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required})),
 lanes:{Harbor:1,Valley:1,Ridge:1},outage:null,delay:0};
const out=surgePlan(input,access);
const choice={number:100,name:"Aster",visit:3,metric:"Head Circumference",hour:24};
const {firstPlan}=require("../src/continuity");
const {visitStock}=require("../src/visit_stock");
const priorPlans=Array.from({length:3},()=>({...firstPlan}));
const replay=surgeProjection(input,out,{...choice,priorPlans,hour:47});
const {stockEnsemble,extraDemand}=require("../src/visit_stock");
const settings={packs:6,life:5000,interval:168,background:{Harbor:0,Valley:0,Ridge:0}};
const options={seed:42,extra:1,chance:20,shared:false};
const {deliveryStudy}=require("../src/visit_stock");
const {dispatchWindow}=require("../src/visit_stock");
const setup={first:2,through:20,interval:2,base:3,extra:5,chance:50};
const projected=dispatchWindow([{left:7,expires:4}],[2,5,6],0,6,setup);
assert.equal(projected.expected,11);
assert.equal(projected.matched,7);
assert.equal(projected.late,1);
assert.equal(projected.reachable,13);
const run=chance=>deliveryStudy(replay,out,{...settings,life:660},options,122,undefined,33,chance);
const zero=run(0),estimate=run(20),high=run(100);
assert.equal(estimate.carried.projected.missed,7552);
assert.equal(estimate.carried.projected.available,103);
assert.equal(zero.carried.projected.missed,zero.carried.expiration.missed);
assert.equal(high.carried.projected.under,0);
assert.deepEqual(estimate.thresholds,high.thresholds);
for(const [i,t] of estimate.evaluation.entries()){
 for(const key of ["independent","carried"]){
   const baseline=t[key].expiration;
   assert.deepEqual(baseline,high.evaluation[i][key].expiration);
   const actual=run=>run.evaluation[i][key].projected.decisions.flatMap(d=>Object.values(d.windows).map(w=>w.actual));
   assert.deepEqual(actual(zero),actual(high));
   assert.deepEqual(t[key].projected.decisions[0].packs,estimate.evaluation[0][key].projected.decisions[0].packs);
   assert.deepEqual(baseline.decisions.map(d=>d.packs),zero.evaluation[i][key].projected.decisions.map(d=>d.packs));
 }
}
for(const n of [101,1.5,-1,NaN])assert.throws(()=>run(n),RangeError);
console.log("Forecast isolation, unchanged realized demand, exact cutoff, bounds and zero forecast passed");
