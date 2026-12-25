const assert=require("node:assert/strict");
const {expirationReplay,useLots}=require("../src/expiry");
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
const run=(depot,local=24,fresh=24)=>expirationReplay(ctx,report,{local,depot,fresh}).rows;
const all=run(10000,10000,10000);
for(const [i,r] of all.entries()){
 const ref=report.rows[i].resupplied;
 assert.deepEqual(r.sites.map(s=>s.starts),ref.outcomes.map(s=>s.starts));
 assert.equal(r.unusedDepot,ref.depot);
 assert.equal(r.unusedSites,ref.unused);
 assert.equal(r.missing,ref.missing);
 assert.equal(r.delayed,ref.delayed);
}
assert(run(48).every(r=>r.horizon===all[0].horizon));
const example=run(48)[2];
assert.deepEqual([example.used,example.expiredSites,example.expiredDepot,example.missing],[85,35,20,35]);
const departure=run(12,24,10000)[0],arrival=run(13,24,10000)[0];
assert.equal(departure.expiredDepot,100);
assert.equal(departure.notSent,85);
assert.equal(departure.transit,0);
assert.equal(arrival.transit,85);
assert.equal(arrival.notSent,0);
assert.equal(arrival.expiredDepot,15);
assert.equal(run(14)[0].used,16);
for(const d of [12,13,14,28,48,10000]){
 const r=run(d)[2];
 assert.equal(r.total,r.used+r.unusedDepot+r.unusedSites+r.expiredDepot+r.transit+r.expiredSites);
 console.log(d,r.originalMissing,r.missing,r.used,r.expiredDepot,r.transit,r.expiredSites,r.unusedDepot,r.unusedSites,r.horizon);
}
for(const bad of [0,-1,null,NaN,2.5,10001])assert.throws(()=>run(bad));
let seed=77;
function rand(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296);}
for(let trial=0;trial<2000;trial++){
 const limit=rand(3)+1;
 const times=Array.from({length:rand(20)},()=>rand(16)).sort((a,b)=>a-b);
 const lots=Array.from({length:rand(7)},(_,id)=>({source:id,arrival:rand(12),expires:rand(24)+1,left:rand(7)}));
 const sorted=structuredClone(lots).sort((a,b)=>a.expires-b.expires||a.arrival-b.arrival);
 const expected={starts:[],sources:[]};
 for(let hour=0;hour<25;hour++){
   for(let j=0;j<limit&&times[expected.starts.length]<=hour;j++){
     const lot=sorted.find(l=>l.left&&l.arrival<=hour&&hour<l.expires);
     if(!lot)break;
     lot.left--;
     expected.starts.push(hour);expected.sources.push(lot.source);
   }
 }
 assert.deepEqual(useLots(times,limit,lots),expected);
}
console.log("2000 hourly comparisons and boundary cases passed");
const {compareExpiration}=require("../src/expiry");
const compare=(fresh,source=ctx,history=report)=>compareExpiration(source,history,{depot:48,local:24,fresh});
const short=compare(24),long=compare(72);
assert.deepEqual([short.fixed.rows[2].missing,short.adaptive.rows[2].missing],[35,35]);
assert.deepEqual([long.fixed.rows[2].missing,long.adaptive.rows[2].missing],[34,14]);
assert.equal(long.changes[2].gained,20);
assert.equal(long.adaptive.rows[2].decisions[1].sites[0].sent,25);
const future={...ctx,burstHour:33};
const earlier={...ctx,burstHour:32};
const replay=c=>compare(72,c,replenish(c,0,8,report.options)).adaptive.rows[2].decisions;
assert.deepEqual(replay(future).slice(0,2),replay(earlier).slice(0,2));
assert.equal(replay(earlier)[2].sites[0].visible-replay(future)[2].sites[0].visible,20);
const {requestTrials}=require("../src/demand");
const {stagedReplay}=require("../src/dispatch");
let checked=0;
// Independent hourly site replay using shipments, not the exported starts.
for(const percent of [0,30,100])for(const lag of [1,8]){
 const staged=stagedReplay(ctx,percent,lag);
 const history=replenish(ctx,percent,lag,report.options);
 const trials=requestTrials(selected,lanes,ctx.extra,ctx.burstHour);
 for(const depot of [12,14,28,48,500])for(const fresh of [1,4,24,72]){
   const result=compareExpiration(ctx,history,{depot,local:24,fresh});
   for(const [i,row] of result.adaptive.rows.entries()){
     const fixed=result.fixed.rows[i];
     assert.equal(row.total,fixed.total);
     assert.equal(row.horizon,fixed.horizon);
     assert.equal(fixed.missing+result.changes[i].lost-result.changes[i].gained,row.missing);
     const pools={depot:settings.depot,fresh:0};
     const initial=staged.rows[i].plan.sites;
     const loads=initial.map(s=>[{at:0,expires:24,n:s.opening}]);
     const room=initial.map(s=>s.capacity);
     for(const trip of ["first","second"])initial.forEach((s,j)=>{
       const at=s[trip+"Arrival"],sent=(trip==="first"?settings.dispatch:staged.decision)<depot?s[trip]:0;
       pools.depot-=sent;room[j]-=sent;
       if(at<depot)loads[j].push({at,expires:depot,n:sent});
     });
     for(const [k,d] of row.decisions.entries()){
       pools.fresh+=history.rows[i].resupplied.history[k].received;
       for(const [j,s] of d.sites.entries()){
         const queue=trials[i].requests[s.site];
         assert.equal(s.visible,queue.filter(q=>q.eligible<=d.hour).length);
         assert(s.sent<=s.visible-s.before);
         room[j]-=s.sent;
         assert.equal(s.routeRemaining,room[j]);assert(room[j]>=0);
         for(const l of s.byLot){
           assert(l.expires>s.arrival);
           pools[l.source]-=l.quantity;
           assert(pools[l.source]>=0);
           loads[j].push({at:s.arrival,expires:l.expires,n:l.quantity});
         }
       }
     }
     for(const [j,s] of row.sites.entries()){
       const q=trials[i].requests[s.site],starts=[];
       const lots=loads[j].sort((a,b)=>a.expires-b.expires);
       for(let h=0;h<=row.horizon;h++){
         if(!q[starts.length]||q[starts.length].eligible>h)continue;
         const lot=lots.find(l=>l.n&&l.at<=h&&h<l.expires);
         if(lot){lot.n--;starts.push(h);}
       }
       assert.deepEqual(s.starts,starts);
       checked++;
     }
   }
 }
}
console.log(checked,"independent site replays and cutoff checks passed");
