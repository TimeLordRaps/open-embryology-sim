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
function run(packs,life,hour=47,reader,number=100){
 const replay=surgeProjection(input,out,{...choice,priorPlans,hour,number});
 return visitStock(replay,out,{packs,life},reader);
}
const result=run(6,5000);
assert.equal(result.independent.at(-1).target.status,"No pack");
assert.equal(result.carried.at(-1).target.observed,118);
assert.equal(result.carried[0].ledger[0].used,3);
assert.equal(result.carried[1].ledger[0].opening,3);
assert.equal(result.carried.at(-1).ledger[2].opening,18);
const release=result.carried.at(-1).target.release-30*168;
assert.equal(run(6,5000,release-1,(name,w)=>{assert.ok(w<30);return null;}).carried.at(-1).target.status,"Pending");
assert.equal(run(6,5000,release).carried.at(-1).target.observed,118);
const never=()=>assert.fail("Unfilled request read a value");
assert.equal(run(0,5000,168,never).carried.at(-1).target.status,"No pack");
assert.equal(run(6,24).carried.at(-1).target.status,"No pack");
assert.equal(run(6,1).carried[0].ledger[0].used,1);
assert.equal(run(6,1).carried[0].ledger[0].expired,5);
assert.equal(run(6,8*168).carried[1].ledger[0].expired,3);
for(const life of [1,24,672,1344,5000])for(const packs of [0,2,6,100]){
 const r=run(packs,life);
 for(const series of [r.independent,r.carried])for(let j=0;j<3;j++){
   let remaining=0;
   for(const wave of series){
     const s=wave.ledger[j];
     assert.equal(s.opening,remaining);
     remaining+=packs-s.used-s.expired-s.discarded;
     assert.equal(s.closing,remaining);
     assert.ok(remaining>=0);
   }
 }
}
priorPlans[1].budget=0;
const denied=run(6,5000).carried[1];
assert.equal(denied.target.status,"Unassigned");
assert.equal(denied.ledger[0].used,0);
assert.throws(()=>run(6,0),RangeError);
console.log("Visit stock conservation, queue consumption, expiration, withholding and missed access passed");
