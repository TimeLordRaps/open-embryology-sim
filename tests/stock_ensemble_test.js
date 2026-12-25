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
const run=(opts={},stock={})=>stockEnsemble(replay,out,{...settings,...stock},{...options,...opts});
const base=run();
console.log(base.gains,base.losses,base.independent,base.carried);
assert.deepEqual(run(),base);
assert.equal(base.gains,58);
assert.equal(base.carried.covered,0);
assert.equal(base.losses,0);
assert.deepEqual(base.carried.missed,[46,49,52]);
assert.notDeepEqual(run({seed:43}).trials,base.trials);
for(const chance of [0,100]){
 const sim=run({chance});
 const q=chance/100;
 const fixed=visitStock(replay,out,{...settings,background:{Harbor:q,Valley:q,Ridge:q}});
 for(const key of ["independent","carried"]){
   const ledger=fixed[key].flatMap(w=>w.ledger);
   const expected={missed:ledger.reduce((a,s)=>a+s.missed,0),short:ledger.reduce((a,s)=>a+s.otherMissed,0),
     demand:54*q,status:fixed[key].at(-1).target.status};
   for(const trial of sim.trials)assert.deepEqual(trial[key],expected);
 }
}
const shared=run({shared:true});
for(const t of shared.trials){
 assert.equal(t.carried.demand%3,0);
 assert.equal(t.independent.demand,t.carried.demand);
}
for(const t of base.trials){
 let total=0;
 for(let k=1;k<=18;k++)for(const site of ["Harbor","Valley","Ridge"])total+=extraDemand(options,t.trial,site,k);
 assert.equal(t.independent.demand,total);
 assert.equal(t.carried.demand,total);
}
// A review before the tracked encounter's start must never expose the reading.
const early=surgeProjection(input,out,{...choice,priorPlans,hour:0});
const before=stockEnsemble(early,out,{...settings,packs:100},options);
assert.equal(before.carried.statuses.Available,undefined);
assert.equal(before.carried.covered,128);
for(const invalid of [{seed:-1},{seed:4294967296},{chance:0.5},{chance:101},{extra:-1},{shared:"false"}])
 assert.throws(()=>run(invalid),RangeError);
console.log("Paired histories, fixed limits, reproducibility, timing and synchrony passed");
