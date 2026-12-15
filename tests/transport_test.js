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
const before=JSON.stringify(forecast);
const example=run(16).rows[2];
assert.deepEqual(example.overtakenBy,[24]);
assert.deepEqual(run(17).rows[2].overtakenBy,[24,28]);
assert.deepEqual([0,16,17,35].map(h=>example.sweep[h].networkMissing),[20,43,33,50]);
assert.equal(example.sweep[35].transit,30);
assert.equal(example.sweep[34].transit,0);
let checked=0;
// Reference implementation ticks one hour at a time using individual expiry
// values from the accepted manifests, independent of departure reconstruction.
for(const site of ["Harbor","Valley","Ridge"])for(const departure of [12,24,28,32,36]){
 const shock=run(0,site,departure);
 const travel=ledger.find(s=>s.site===site).arrival-settings.dispatch;
 for(const [i,r] of shock.rows.entries()){
   const s=forecast.rows[i].sites.find(v=>v.site===site);
   const times=trials[i].starts[site];
   for(const result of r.sweep){
     const receipts=new Map();
     let transit=s.transit,rejected=0,stock=[],cursor=0,longer=0,shorter=0;
     for(const lot of s.lots){
       const h=lot.arrival+(lot.arrival===departure+travel?result.hours:0);
       if(h>=lot.expires){transit+=lot.quantity;continue;}
       if(!receipts.has(h))receipts.set(h,[]);
       receipts.get(h).push(...Array(lot.quantity).fill(lot.expires));
     }
     for(let h=0;h<=r.horizon;h++){
       stock=stock.filter(e=>e>h);
       for(const expires of (receipts.get(h)||[]).sort((a,b)=>a-b)){
         if(stock.length===base.caps[site])rejected++;
         else stock.push(expires);
       }
       stock.sort((a,b)=>a-b);
       if(stock.length&&times[cursor]<=h){
         if(h>s.starts[cursor])longer++;
         if(h<s.starts[cursor])shorter++;
         cursor++;stock.shift();
       }
     }
     assert.deepEqual([result.missing,result.rejected,result.transit,result.longer,result.shorter],
       [times.length-cursor,rejected,transit,longer,shorter]);
     checked++;
   }
 }
}
assert.equal(JSON.stringify(forecast),before);
for(const bad of [-1,49,1.1,null])assert.throws(()=>run(bad));
assert.throws(()=>run(2,"Unknown"));
assert.throws(()=>run(2,"Harbor",13));
const short=compareExpiration(ctx,report,{local:24,depot:13,fresh:72});
const shortForecast=receivingComparison(ctx,report,short.fixed.life,storageReplay(ctx,short,base.caps)).forecast;
assert.equal(travelShock(ctx,shortForecast,base.caps,"Harbor",12,0).rows[2].actual.transit,30);
console.log(checked,"hourly replays, expiry, simultaneous arrival, overtaking, invalid controls passed");
