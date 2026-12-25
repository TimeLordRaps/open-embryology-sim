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
const replay=(hours,lag,protect)=>recoverRoute(ctx,forecast,base.caps,run(hours),lag,protect).rows[2];
assert.deepEqual([false,true].map(p=>replay(17,0,p).networkMissing),[44,33]);
assert.equal(replay(17,16,true).history.find(h=>h.hour===28).informed,true);
assert.equal(replay(17,17,true).history.find(h=>h.hour===28).informed,false);
assert.equal(replay(17,0,true).actual.rejected,11);
assert.equal(replay(16,0,true).networkMissing,44);
let checks=0;
for(const site of ["Harbor","Valley","Ridge"])for(const departure of [12,24,28,32,36]){
 for(const delay of [0,4,16,17,35,48]){
   const shock=run(delay,site,departure);
   for(const lag of [0,12,16,17,168])for(const protect of [true,false]){
     const recovery=recoverRoute(ctx,forecast,base.caps,shock,lag,protect);
     for(const [i,row] of recovery.rows.entries()){
       const ref=shock.rows[i],times=trials[i].starts[site];
       let available=0;
       const loads=[];
       for(const h of row.history){
         available+=h.planned-h.sent;
         assert(available>=0);
         assert.equal(h.visible,trials[i].requests[site].filter(j=>j.eligible<=h.hour).length);
         if(h.hour<=departure||h.hour<departure+lag||!ref.affected||!delay){
           assert(!h.informed);assert.equal(h.planned,h.sent);
         }
         for(const load of h.loads){
           assert.equal(load.arrival,h.hour+ledger.find(s=>s.site===site).arrival-settings.dispatch+(h.hour===departure?delay:0));
           if(h.informed)assert(load.arrival<load.expires);
           loads.push(load);
         }
       }
       assert.equal(available,row.expiredHeld+row.held);
       if(!delay||!ref.affected||lag===168)assert.deepEqual(row.actual.starts,ref.actual.starts);
       // Independent physical pack simulation, including arrival ties.
       const starts=[];
       let shelf=Array(settings.opening).fill(24),refused=0;
       for(let hour=0;hour<=ref.horizon;hour++){
         shelf=shelf.filter(e=>e>hour);
         for(const l of loads.filter(l=>l.arrival===hour&&l.expires>hour).sort((a,b)=>a.expires-b.expires)){
           const admitted=Math.min(l.quantity,base.caps[site]-shelf.length);
           refused+=l.quantity-admitted;
           shelf.push(...Array(admitted).fill(l.expires));
         }
         if(shelf.length&&times[starts.length]<=hour){
           shelf.sort((a,b)=>a-b);shelf.shift();starts.push(hour);
         }
       }
       assert.deepEqual(starts,row.actual.starts);assert.equal(refused,row.actual.rejected);
       checks++;
     }
   }
 }
}
for(const lag of [NaN,null,-1,169,2.5])assert.throws(()=>replay(17,lag,true));
console.log(checks,"notification, held stock, frozen decisions and independent queue comparisons passed");
const estimateRun=(shock,estimate,lag=0,protect=true)=>recoverRoute(ctx,forecast,base.caps,shock,lag,protect,estimate);
const late=run(17);
assert.equal(estimateRun(late,16).rows[2].networkMissing,46);
assert.equal(estimateRun(late,17).rows[2].networkMissing,33);
assert.equal(estimateRun(run(0),16).rows[2].networkMissing,32);
for(const bad of [NaN,null,-1,49,0.5])assert.throws(()=>estimateRun(late,bad));
// Physical arrivals in exported load records are retrospective. All decisions
// and lot quantities must remain invariant to hidden changes in actual delay.
function decisions(history){
 return history.map(({loads,...h})=>({...h,loads:loads.map(({expires,quantity})=>({expires,quantity}))}));
}
const shocks=[0,1,16,17,35,48].map(d=>run(d));
let pairs=0;
for(const estimate of [0,8,16,17,35,48])for(const lag of [0,16,17,168])for(const protect of [false,true]){
 const expected=estimateRun(shocks[0],estimate,lag,protect);
 for(const physical of shocks){
   const outcome=estimateRun(physical,estimate,lag,protect);
   for(const [i,r] of outcome.rows.entries()){
     assert.deepEqual(decisions(r.history),decisions(expected.rows[i].history));
     if(!estimate||lag===168)assert.deepEqual(r.actual.starts,physical.rows[i].actual.starts);
     const trips=r.history.flatMap(h=>h.loads);
     const times=trials[i].starts.Harbor;
     let inventory=Array(5).fill(24);
     const starts=[];
     for(let t=0;t<=physical.rows[i].horizon;t++){
       inventory=inventory.filter(e=>e>t);
       for(const lot of trips.filter(l=>l.arrival===t&&l.expires>t).sort((a,b)=>a.expires-b.expires))
         inventory.push(...Array(Math.min(lot.quantity,30-inventory.length)).fill(lot.expires));
       if(inventory.length&&times[starts.length]<=t){
         inventory.sort((a,b)=>a-b);inventory.shift();starts.push(t);
       }
     }
     assert.deepEqual(starts,r.actual.starts);
     pairs++;
   }
 }
}
console.log(pairs,"fixed-report decision and physical arrival checks passed");
