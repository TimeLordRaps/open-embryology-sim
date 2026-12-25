const assert=require("node:assert/strict");
const {stagedReplay,stagedStarts}=require("../src/dispatch");
const {surgePlan}=require("../src/surge");
const {access}=require("../src/trajectory");
const {supplyReplay}=require("../src/supply_replay");
const {demandTrials,fixedSupplyComparison}=require("../src/demand");
const lanes={Harbor:1,Valley:1,Ridge:1};
const required=access("Harbor",24).map(s=>s.name);
const cases=Array.from({length:100},(_,i)=>({arrival:Math.floor(i/5),origin:"Harbor",deadline:24,budget:40,required}));
const {selected}=surgePlan({cases,lanes,outage:null,delay:0},access);
function context(depot,burstHour,routes){
 const settings={dispatch:12,opening:5,depot,routes};
 const {ledger}=supplyReplay(selected,lanes,settings);
 return {selected,lanes,settings,ledger,extra:20,burstHour};
}
const fixed=context(100,0);
const leftovers=stagedReplay(fixed,0,8);
const half=stagedReplay(fixed,50,8);
assert.deepEqual([half.rows[2].originalMissing,leftovers.rows[2].missing,half.rows[2].missing],[20,5,5]);
assert.deepEqual([half.rows[2].longer,half.rows[2].gained,half.rows[2].lost],[8,18,3]);
assert.equal(half.rows[0].missing,1);
assert.equal(leftovers.rows[0].missing,0);
const decisions=r=>r.plan.sites.map(s=>[s.first,s.second,s.visible]);
const before=stagedReplay(context(100,21),25,8);
for(const r of before.rows.slice(2).filter((_,i)=>i%2===0))assert.deepEqual(decisions(r),decisions(before.rows[0]));
const at=stagedReplay(context(100,20),25,8);
assert.equal(at.rows[2].plan.sites[0].visible,before.rows[2].plan.sites[0].visible+20);
assert.notDeepEqual(decisions(at.rows[2]),decisions(before.rows[2]));
for(const depot of [0,7,80,100])for(const hold of [0,1,25,50,99,100])for(const lag of [1,8,168]){
 const routes={Harbor:{capacity:0,delay:0},Valley:{capacity:6,delay:25},Ridge:{capacity:100,delay:1}};
 const ctx=context(depot,7,routes);
 const {rows}=stagedReplay(ctx,hold,lag);
 const reference=fixedSupplyComparison(demandTrials(selected,lanes,20,7),ctx.ledger,depot,lanes);
 for(const [i,r] of rows.entries()){
   const {sites,remaining,reserve}=r.plan;
   assert.equal(r.originalMissing,reference.current[i].unfilled);
   assert.equal(r.originalDelayed+r.originalMissing,reference.current[i].missed);
   assert.equal(r.missing,r.originalMissing-r.gained+r.lost);
   assert.equal(sites.reduce((n,s)=>n+s.first+s.second,remaining),depot);
   assert.equal(sites.reduce((n,s)=>n+s.first,reserve),depot);
   assert.equal(sites.reduce((n,s)=>n+s.opening+s.first+s.second-s.unused,r.missing),reference.current[i].requests);
   for(const s of sites){
     assert(s.first+s.second<=s.capacity);
     assert(s.second<=Math.max(0,s.visible-s.first-s.opening));
     assert.equal(s.first,rows[0].plan.sites.find(p=>p.site===s.site).first);
   }
 }
}
for(const limit of [1,2,3])for(let mask=0;mask<128;mask++)for(let a=0;a<4;a++)for(let b=0;b<4;b++){
 const times=Array.from({length:7},(_,i)=>i).filter(i=>mask&(1<<i)).map(i=>Math.floor(i/limit));
 const s={opening:1,first:a,second:b,firstArrival:2,secondArrival:4};
 const expected=[];
 let inventory=s.opening;
 for(let h=0;h<14;h++){
   if(h===2)inventory+=a;
   if(h===4)inventory+=b;
   for(let j=0;j<limit&&inventory&&times[expected.length]<=h;j++){expected.push(h);inventory--;}
 }
 assert.deepEqual(stagedStarts(times,limit,s),expected);
}
for(const [a,b] of [[-1,1],[101,1],[1,0],[1,169],[0.5,8]])assert.throws(()=>stagedReplay(fixed,a,b));
console.log("Cutoff, conservation, closures, matching and 6144 hourly queue checks passed");
