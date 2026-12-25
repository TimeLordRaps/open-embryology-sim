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
const study=deliveryStudy(replay,out,settings,options,122);
console.log(study.independent,study.carried);
assert.equal(study.independent.packs,60);
assert.equal(study.carried.packs,19);
assert.equal(study.carried.current.available,71);
assert.deepEqual(deliveryStudy(replay,out,settings,options,122),study);
const second={...options,seed:(options.seed+Math.imul(0x9e3779b9,3*128*65536))>>>0};
const check=(packs,opts)=>stockEnsemble(replay,out,{...settings,packs},opts);
for(const key of ["independent","carried"]){
 const fit=study[key];
 assert.ok(fit.covered>=122&&fit.below<122);
 for(const n of [fit.packs-1,fit.packs]){
   const first=check(n,options);
   assert.equal(first[key].covered,n===fit.packs?fit.covered:fit.below);
   for(const t of first.trials)assert.equal(!t[key].short&&!t[key].missed,study.thresholds[t.trial][key]<=n);
 }
 for(const field of ["candidate","current"]){
   const reference=check(field==="current"?settings.packs:fit.packs,second);
   assert.equal(reference[key].covered,fit[field].covered);
   for(const {trial,...r} of reference.trials){
     const {short,missed,status}=r[key];
     assert.deepEqual(study.evaluation[trial][key][field],{short,missed,status});
   }
 }
}
const fixed=deliveryStudy(replay,out,settings,{...options,chance:0},128);
const known=visitStock(replay,out,settings).minimum;
assert.equal(fixed.independent.packs,known.independent);
assert.equal(fixed.carried.packs,known.carried);
const none=deliveryStudy(replay,out,{...settings,life:1},options,1);
assert.equal(none.carried.packs,null);
assert.equal(none.independent.candidate,null);
assert.equal(none.carried.attainable,0);
const deniedInput={...input,cases:input.cases.map(c=>({...c,budget:0}))};
const deniedOut=surgePlan(deniedInput,access);
const firstVisit=surgeProjection(deniedInput,deniedOut,{...choice,priorPlans:[],visit:0});
const empty=deliveryStudy(firstVisit,deniedOut,settings,{...options,chance:0},128);
assert.equal(empty.carried.packs,0);
assert.equal(empty.carried.below,null);
assert.equal(empty.carried.candidate.available,0);
for(const target of [0,129,1.5,NaN])assert.throws(()=>deliveryStudy(replay,out,settings,options,target),RangeError);
console.log("Delivery thresholds, second-set replay, no fit, zero demand and bounds passed");
