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
const {receivingComparison}=require("../src/receiving");
const {travelShock}=require("../src/transport");
const {recoverRoute}=require("../src/recovery");
const {bloodTransport}=require("../src/blood_reviews");
const {comparison,storage}=constrained(),{caps}=storage;
const {forecast}=receivingComparison(context,report,comparison.fixed.life,storage);
function experiment(site,delay,estimate=delay,followUp=null,receiptLag=0){
 const shock=travelShock(context,forecast,caps,site,12,delay);
 const run=(d,f=null,l=null)=>recoverRoute(context,forecast,caps,shock,0,true,d,f,l);
 return {forecast,shock,service:run(estimate),revised:run(estimate,followUp),confirmed:run(estimate,followUp,receiptLag)};
}
function check(hour,data,reader){
 const replay=surgeProjection(input,out,{...choice,hour});
 return bloodTransport(replay,bloodReviews(replay,context,report),data,reader);
}
const data=experiment("Ridge",16);
const before=check(14,data,()=>assert.fail("Unreleased observation"));
assert.equal(before.rows[0].scheduled.release,34);
const during=check(15,data).rows[0];
assert.equal(during.scheduled.observed,118);
assert.equal(during.delayed.release,46);
assert.equal(during.delayed.observed,null);
assert.equal(check(26,data).rows[0].confirmed.observed,null);
assert.equal(check(27,data).rows[0].confirmed.observed,118);
assert.equal(check(168,data).rows[6].delayed.status,"Unfilled");
for(const r of check(18,experiment("Harbor",16)).rows){
 for(const k of ["delayed","reported","updated","confirmed"])assert.deepEqual(r[k],r.scheduled);
}
for(const r of check(18,experiment("Ridge",0)).rows)assert.deepEqual(r.scheduled,r.delayed);
const broken=structuredClone(data);
broken.shock.rows[0].actual.missing++;
assert.throws(()=>check(18,broken),/queue size/);
console.log("Transport timing, unaffected sites, missing packs and queue mismatch passed");
const other={...context,settings:{...settings,depot:100},burstHour:25};
other.ledger=supplyReplay(out.selected,input.lanes,other.settings).ledger;
const more=replenish(other,0,8,report.options);
const cmp=compareExpiration(other,more,{local:24,depot:48,fresh:72});
const limited=storageReplay(other,cmp,caps);
const plan=receivingComparison(other,more,cmp.fixed.life,limited).forecast;
const alert=travelShock(other,plan,caps,"Harbor",12,0);
const service=recoverRoute(other,plan,caps,alert,0,true,16);
const confirmed=recoverRoute(other,plan,caps,alert,0,true,16,null,0);
const harborQueue=require("../src/demand").requestTrials(other.selected,other.lanes,20,25)[2].requests.Harbor;
function falseAlarm(hour){
 const replay=surgeProjection(input,out,{...choice,number:86,hour});
 return bloodTransport(replay,bloodReviews(replay,other,more),
   {forecast:plan,shock:alert,service,revised:service,confirmed}).rows[2];
}
const recovered=falseAlarm(46);
assert.equal(harborQueue[recovered.position-1].caseNumber,86);
assert.equal(recovered.reported.status,"Unfilled");
assert.equal(recovered.confirmed.release,63);
assert.equal(falseAlarm(45).confirmed.observed,null);
assert.equal(recovered.confirmed.observed,118);
console.log("Confirmation restores a previously unfilled individual result at network hour 63");
