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
const {individualBlood}=require("../src/individual_blood");
const {supplyReplay}=require("../src/supply_replay");
const {replenish}=require("../src/replenish");
const {bloodReviews}=require("../src/blood_reviews");
const settings={opening:5,depot:80,dispatch:12};
const {ledger}=supplyReplay(out.selected,input.lanes,settings);
const context={settings,ledger,selected:out.selected,lanes:input.lanes,extra:20,burstHour:0};
const report=replenish(context,25,8,{rounds:4,interval:4,delivery:25,deliveryRound:2});
const {compareExpiration}=require("../src/expiry");
const {storageReplay}=require("../src/storage");
function constrained(fresh=24,capacity=30){
 const comparison=compareExpiration(context,report,{local:24,depot:48,fresh});
 const storage=storageReplay(context,comparison,{Harbor:30,Valley:30,Ridge:capacity});
 return {comparison,storage};
}
const {bloodLimits}=require("../src/blood_reviews");
function check(hour,life,cap,reader){
 const replay=surgeProjection(input,out,{...choice,hour});
 const reviews=bloodReviews(replay,context,report);
 const {comparison,storage}=constrained(life,cap);
 return bloodLimits(replay,reviews,comparison,storage,reader).rows;
}
const never=()=>assert.fail("Premature observation");
const early=check(17,24,30,never);
const ready=check(18,24,30);
const small=check(18,24,5);
const expired=check(168,1,30,never);
for(const policy of ["fixed","adaptive"]){
 assert.equal(early[0][policy].storage.status,"Reporting");
 assert.equal(ready[0][policy].storage.observed,118);
 assert.equal(small[0][policy].expiration.release,37);
 assert.equal(small[0][policy].storage.release,null);
 assert.ok(small[0][policy].refusedAtSite>0);
 assert.equal(expired[0][policy].expiration.status,"Unfilled");
 assert.equal(ready[6][policy].storage.release,54);
 assert.equal(ready[6][policy].storage.observed,null);
}
console.log("Constrained release boundaries and withholding passed");
