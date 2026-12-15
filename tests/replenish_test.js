const assert=require("node:assert/strict");
const {replenish}=require("../src/replenish");
const {stagedReplay}=require("../src/dispatch");
const {requestTrials}=require("../src/demand");
const {supplyReplay}=require("../src/supply_replay");
const {surgePlan}=require("../src/surge");
const {access}=require("../src/trajectory");
const required=access("Harbor",24).map(s=>s.name);
const lanes={Harbor:1,Valley:1,Ridge:1};
const cases=Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required}));
const {selected}=surgePlan({cases,lanes,outage:null,delay:0},access);
function context(burstHour,routes){
 const settings={opening:5,dispatch:12,depot:100,routes};
 const {ledger}=supplyReplay(selected,lanes,settings);
 return {settings,ledger,selected,lanes,burstHour,extra:20};
}
const options={rounds:4,interval:4,deliveryRound:2,delivery:25};
const run=(hour,opt=options)=>replenish(context(hour),0,8,opt).rows[2];
const a=run(25),b=run(24);
console.log(a.initialMissing,a.existing.missing,a.resupplied.missing,a.resupplied.history.map(h=>[h.hour,h.received,h.depot,h.records[0].sent]));
assert.deepEqual(a.resupplied.history[0],run(33).resupplied.history[0]);
assert.equal(a.resupplied.history[0].records[0].sent,0);
assert.equal(b.resupplied.history[0].records[0].sent,15);
assert.deepEqual(a.existing.history[0],a.resupplied.history[0]);
assert.deepEqual(run(25,{...options,rounds:1}).resupplied.history,a.existing.history.slice(0,1));
assert.deepEqual(run(25,{...options,deliveryRound:5}).resupplied,a.existing);
assert.deepEqual(run(37).resupplied.history,run(40).resupplied.history);
const routes={Harbor:{capacity:1000,delay:30},Valley:{capacity:0,delay:0},Ridge:{capacity:10,delay:5}};
let checked=0;
for(const ctx of [context(21),context(26,routes)])for(const percent of [0,25,100]){
 const staged=stagedReplay(ctx,percent,8);
 const trials=requestTrials(selected,lanes,ctx.extra,ctx.burstHour);
 const report=replenish(ctx,percent,8,options);
 for(const [i,row] of report.rows.entries())for(const key of ["existing","resupplied"]){
   const replay=row[key],base=staged.rows[i].plan;
   let depot=base.remaining;
   const ships=base.sites.map(s=>s.first+s.second);
   for(const h of replay.history){
     depot+=h.received;
     for(const [j,s] of h.records.entries()){
       assert.equal(s.committed,ships[j]+base.sites[j].opening);
       assert.equal(s.visible,trials[i].requests[s.site].filter(r=>r.eligible<=h.hour).length);
       assert(s.sent<=s.need&&s.sent<=s.room);
       ships[j]+=s.sent;
       assert(ships[j]<=base.sites[j].capacity);
       depot-=s.sent;
     }
     assert.equal(depot,h.depot);assert(depot>=0);
   }
   assert.equal(depot+ships.reduce((a,b)=>a+b,0),ctx.settings.depot+(key==="existing"?0:25));
   for(const [j,s] of base.sites.entries()){
     const arrivals=new Map([[s.firstArrival,s.first],[s.secondArrival,s.second]]);
     for(const h of replay.history){
       const r=h.records[j];
       if(r.sent)arrivals.set(r.arrival,r.sent);
     }
     let available=s.opening;
     const times=trials[i].starts[s.site],expected=[];
     for(let hour=0;hour<=300;hour++){
       available+=arrivals.get(hour)||0;
       for(let n=0;n<lanes[s.site]&&available&&times[expected.length]<=hour;n++){
         expected.push(hour);available--;
       }
     }
     assert.deepEqual(replay.outcomes[j].starts,expected);
     assert.equal(replay.outcomes[j].unused,available);
     checked++;
   }
 }
}
for(const bad of [{interval:0},{rounds:25},{delivery:-1},{deliveryRound:0.5}])assert.throws(()=>run(25,{...options,...bad}));
console.log(checked,"hourly site comparisons and review boundaries passed");
