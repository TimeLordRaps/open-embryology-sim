const assert=require("node:assert/strict");
const {storageReplay}=require("../src/storage");
const {compareExpiration}=require("../src/expiry");
const {replenish}=require("../src/replenish");
const {surgePlan}=require("../src/surge");
const {access}=require("../src/trajectory");
const {supplyReplay}=require("../src/supply_replay");
const lanes={Harbor:1,Valley:1,Ridge:1};
const required=access("Harbor",24).map(s=>s.name);
const cases=Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required}));
const {selected}=surgePlan({cases,lanes,outage:null,delay:0},access);
const settings={opening:5,dispatch:12,depot:100};
const {ledger}=supplyReplay(selected,lanes,settings);
const ctx={settings,ledger,selected,lanes,burstHour:25,extra:20};
const report=replenish(ctx,0,8,{rounds:4,interval:4,deliveryRound:2,delivery:25});
const comparison=compareExpiration(ctx,report,{depot:48,local:24,fresh:72});

const storage=caps=>storageReplay(ctx,comparison,caps);
const base=storage({Harbor:30,Valley:30,Ridge:30});
const {receivingComparison}=require("../src/receiving");

const {travelShock}=require("../src/transport");
const forecast=receivingComparison(ctx,report,comparison.fixed.life,base).forecast;

const run=(delay,site="Harbor",hour=12)=>travelShock(ctx,forecast,base.caps,site,hour,delay);
const {recoverRoute}=require("../src/recovery");
const check=(delay,lag,update=null,site="Harbor")=>
 recoverRoute(ctx,forecast,base.caps,run(delay,site),0,true,16,update,lag).rows[2];
const early=check(0,11),late=check(0,12),never=check(0,168);
assert.equal(never.networkMissing,32);
assert.equal(early.networkMissing,20);
assert.equal(early.history.find(h=>h.confirmed).hour,24);
assert.equal(late.history.find(h=>h.confirmed).hour,28);
assert.deepEqual(late.history.slice(0,2),never.history.slice(0,2));
assert.equal(late.history[1].sent,4);
assert.equal(early.history[1].sent,5);
const conflict=check(0,0,{after:16,estimate:48});
assert.deepEqual(conflict.history,early.history);
assert.equal(check(35,0).receipt.expired,30);
assert.equal(check(16,0).receipt.accepted,30);
let absent=0,refusals=0;
for(const site of Object.keys(lanes))for(const hour of [12,24,28,32,36])for(const delay of [0,4,12,13,16,17,35]){
 const shock=run(delay,site,hour);
 const result=recoverRoute(ctx,forecast,base.caps,shock,0,true,16,null,0);
 result.rows.forEach(({receipt},i)=>{
   if(!shock.rows[i].affected){assert.equal(receipt,null);absent++;return;}
   assert.equal(receipt.departure,hour);
   assert.equal(receipt.arrival,shock.rows[i].actualArrival);
   refusals+=receipt.refused;
 });
}
assert.ok(absent>0);
assert.ok(refusals>0);
for(const lag of [-1,0.5,169,NaN])assert.throws(()=>check(0,lag),RangeError);
for(let d=0;d<=48;d++){
 const now=check(d,0),unconfirmed=check(d,168);
 const r=now.receipt;
 assert.equal(r.total,r.accepted+r.refused+r.expired);
 assert.deepEqual(now.history.filter(h=>h.hour<r.arrival),unconfirmed.history.filter(h=>h.hour<r.arrival));
 if(r.arrival>36)assert.deepEqual(now.actual,unconfirmed.actual);
}
console.log("Receipt timing, conflicts and accounting passed");

