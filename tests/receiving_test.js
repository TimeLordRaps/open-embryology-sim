const assert=require("node:assert/strict");
const {storageReplay}=require("../src/storage");
const {receivingComparison}=require("../src/receiving");
const {compareExpiration}=require("../src/expiry");
const {requestTrials}=require("../src/demand");
const {replenish}=require("../src/replenish");
const {surgePlan}=require("../src/surge");
const {access}=require("../src/trajectory");
const {supplyReplay}=require("../src/supply_replay");
const required=access("Harbor",24).map(s=>s.name);
const names=["Harbor","Valley","Ridge"];
let checked=0,slots=0;
for(let k=0;k<24;k++){
 const lanes={Harbor:k%3+1,Valley:2,Ridge:1};
 const cases=Array.from({length:36},(_,i)=>({arrival:i%14,origin:names[i%3],deadline:24,budget:40,required}));
 const {selected}=surgePlan({cases,lanes,outage:null,delay:0},access);
 const settings={opening:k%5,dispatch:k%8,depot:32,routes:{
   Harbor:{capacity:k%2?25:5,delay:2},Valley:{capacity:k%4?45:0,delay:8},Ridge:{capacity:30,delay:k%7}}};
 const {ledger}=supplyReplay(selected,lanes,settings);
 const ctx={settings,ledger,selected,lanes,burstHour:10+k%12,extra:15};
 const report=replenish(ctx,k%4*25,3+k%6,{rounds:6,interval:3,deliveryRound:3,delivery:24});
 const life={depot:6+k,local:4+k,fresh:10+2*k};
 const comparison=compareExpiration(ctx,report,life);
 const trials=requestTrials(selected,lanes,ctx.extra,ctx.burstHour);
 const caps={Harbor:4+k%8,Valley:6,Ridge:9};
 const storage=storageReplay(ctx,comparison,caps);
 const before=JSON.stringify([ctx,report,storage]);
 const replay=receivingComparison(ctx,report,life,storage);
 assert.equal(JSON.stringify([ctx,report,storage]),before);
 for(const [i,row] of replay.forecast.rows.entries()){
   const delta=replay.rows[i];
   assert.equal(delta.rejected,0);
   assert.equal(delta.previousMissing-delta.missing,delta.gained-delta.lost);
   const trips=[...row.earlyTrips,...row.decisions.flatMap(d=>d.sites.map(s=>({...s,hour:d.hour})))];
   for(const s of row.sites){
     const requests=trials[i].requests[s.site],cap=caps[s.site],limit=lanes[s.site];
     const route=trips.filter(t=>t.site===s.site);
     assert(route.reduce((n,t)=>n+t.sent,0)<=settings.routes[s.site].capacity);
     // Explicit hourly service of individual packs, stopping before receipt.
     function simulate(through,known){
       let shelf=[],starts=[];
       for(let hour=0;hour<through;hour++){
         shelf=shelf.filter(exp=>exp>hour);
         for(const lot of s.lots)if(lot.arrival===hour)
           shelf.push(...Array(lot.quantity).fill(lot.expires));
         assert(shelf.length<=cap);
         shelf.sort((a,b)=>a-b);
         for(let j=0;j<limit&&shelf.length&&requests[starts.length]?.eligible<=Math.min(hour,known);j++){
           starts.push(hour);shelf.shift();
         }
       }
       return {starts,held:shelf.filter(exp=>exp>through).length};
     }
     for(const t of route){
       assert.equal(t.visible,requests.filter(r=>r.eligible<=t.hour).length);
       assert.equal(t.space,cap-simulate(t.arrival,t.hour).held);
       assert(t.sent<=t.space);
       slots++;
     }
     assert.deepEqual(simulate(row.horizon+1,Infinity).starts,s.starts);
     checked++;
   }
 }
}
console.log({checked,slots});
