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
const original=JSON.stringify(comparison);
const run=caps=>storageReplay(ctx,comparison,caps);
const base=run({Harbor:30,Valley:30,Ridge:30});
console.log(base.minimum);
for(const policy of Object.keys(base.policies)){
 const row=base.policies[policy][2];
 console.log(policy,row.used,row.expired,row.rejected,row.unused,row.originalMissing,row.missing,row.sites[0].receipts);
 const fitted=run(base.minimum).policies[policy];
 for(const [i,r] of fitted.entries()){
   assert.equal(r.rejected,0);
   assert.deepEqual(r.sites.map(s=>s.starts),comparison[policy].rows[i].sites.map(s=>s.starts));
 }
}
for(const [site,n] of Object.entries(base.minimum)){
 if(n===settings.opening)continue;
 const below=run({...base.minimum,[site]:n-1});
 assert(Object.values(below.policies).flat().some(r=>r.rejected>0));
}
for(const bad of [0,4,NaN,5.5,3001])assert.throws(()=>run({...base.minimum,Harbor:bad}));
assert.equal(JSON.stringify(comparison),original);
let seed=192;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296);}
for(let i=0;i<3000;i++){
 const times=Array.from({length:rand(24)},()=>rand(23)).sort((a,b)=>a-b);
 const lots=Array.from({length:rand(10)},()=>{
   const arrival=rand(12);
   return {arrival,expires:arrival+1+rand(17),quantity:rand(9)};
 });
 const limit=1+rand(4),cap=rand(20);
 const actual=receiveLots(times,limit,lots,24,cap);
 // One entry per physical pack. Tick each hour independently of event replay.
 let shelf=[],expired=0,rejected=0,peak=0;
 const starts=[];
 for(let h=0;h<=24;h++){
   expired+=shelf.filter(x=>x===h).length;
   shelf=shelf.filter(x=>x>h);
   const incoming=lots.filter(l=>l.arrival===h).flatMap(l=>Array(l.quantity).fill(l.expires)).sort((a,b)=>a-b);
   rejected+=Math.max(0,shelf.length+incoming.length-cap);
   shelf.push(...incoming.slice(0,cap-shelf.length));shelf.sort((a,b)=>a-b);
   peak=Math.max(peak,shelf.length);
   for(let j=0;j<limit&&shelf.length&&times[starts.length]<=h;j++){shelf.shift();starts.push(h);}
 }
 assert.deepEqual([actual.starts,actual.peak,actual.expired,actual.rejected,actual.unused],[starts,peak,expired,rejected,shelf.length]);
}
console.log("3000 hourly comparisons, peak boundaries and conservation passed");
