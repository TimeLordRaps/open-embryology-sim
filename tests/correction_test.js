const assert=require("node:assert/strict");
const {receiveLots,storageReplay}=require("../src/storage");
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
const {requestTrials}=require("../src/demand");
const {travelShock}=require("../src/transport");
const forecast=receivingComparison(ctx,report,comparison.fixed.life,base).forecast;
const trials=requestTrials(selected,lanes,ctx.extra,ctx.burstHour);
const run=(delay,site="Harbor",hour=12)=>travelShock(ctx,forecast,base.caps,site,hour,delay);
const {recoverRoute}=require("../src/recovery");
const {correctionReplay}=require("../src/recovery");
const shock=run(17);
const initial=recoverRoute(ctx,forecast,base.caps,shock,0,true,16);
const compare=(after,estimate=17)=>correctionReplay(ctx,forecast,base.caps,shock,initial,2,{after,estimate});
const onTime=compare(16),late=compare(17);
assert.equal(onTime.revised.rows[2].networkMissing,33);
assert.equal(late.revised.rows[2].networkMissing,46);
assert.deepEqual(onTime.revised.rows[2].history.map(h=>h.sent),[30,4,12,3,4]);
assert.deepEqual(late.revised.rows[2].history.map(h=>h.sent),[30,4,0,3,4]);
assert.equal(compare(16,0).revised.rows[2].history.find(h=>h.hour===28).sent,12);
assert.deepEqual(compare(0).revised.rows[2].actual,recoverRoute(ctx,forecast,base.caps,shock,0,true).rows[2].actual);
const strip=history=>history.map(({estimate,updated,...rest})=>rest);
let checked=0;
for(const estimate of [0,16,17,35,48]){
 const comparison=compare(0,estimate);
 for(let after=0;after<=168;after++){
   const r=recoverRoute(ctx,forecast,base.caps,shock,0,true,16,{after,estimate});
   const windows=comparison.windows.filter(w=>w.start<=after&&after<=w.end);
   assert.equal(windows.length,1);
   const [w]=windows;
   assert.equal(w.missing,r.rows[2].networkMissing);
   assert.equal(w.refused,r.rows[2].actual.rejected);
   assert.equal(w.firstUse,r.rows[2].history.find(h=>h.updated)?.hour??null);
   for(const [i,row] of r.rows.entries()){
     const prefix=h=>h.hour<12+after||h.hour===12;
     assert.deepEqual(strip(row.history.filter(prefix)),initial.rows[i].history.filter(prefix));
     if(estimate===16||after>24)assert.deepEqual(row.actual,initial.rows[i].actual);
     for(const h of row.history)for(const l of h.loads)assert.equal(l.arrival,h.hour+1+(h.hour===12?17:0));
     checked++;
   }
 }
}
// A first report predicting transit expiry can be corrected before the next
// decision, and a previously viable lot can become unusable in the projection.
for(const [first,next] of [[48,17],[17,48],[0,17],[17,0]]){
 const changed=recoverRoute(ctx,forecast,base.caps,shock,0,true,first,{after:12,estimate:next});
 const reference=recoverRoute(ctx,forecast,base.caps,shock,0,true,next);
 for(const [i,r] of changed.rows.entries())assert.deepEqual(r.actual,reference.rows[i].actual);
}
for(const invalid of [-1,169,0.5,NaN,"1"])assert.throws(()=>compare(invalid));
for(const invalid of [-1,49,0.5,NaN,"1"])assert.throws(()=>compare(16,invalid));
console.log(checked,"scenario checks, follow-up boundaries, expiry reversals and cancellation passed");
