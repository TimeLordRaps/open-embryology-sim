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
const {firstPlan}=require("../src/continuity");
const {visitStock}=require("../src/visit_stock");
const priorPlans=Array.from({length:3},()=>({...firstPlan}));
const replay=surgeProjection(input,out,{...choice,priorPlans,hour:47});
const run=(Ridge,interval=168,life=5000,packs=6)=>visitStock(replay,out,{packs,life,interval,background:{Harbor:0,Valley:0,Ridge}});
const other=run(1);
assert.equal(run(0).carried.at(-1).target.observed,118);
assert.equal(other.carried.at(-1).target.status,"No pack");
assert.equal(other.carried[0].ledger[2].otherUsed,6);
assert.equal(other.carried[0].ledger[2].otherMissed,1);
assert.equal(run(1,168,168).minimum.carried,null);
assert.deepEqual(other.minimum,{independent:59,carried:17});
assert.equal(other.carried[3].ledger[2].otherMissed,1);
const {scheduledVisit}=require("../src/continuity");
const events=new Map();
const waveHours=[12*168,20*168,26*168,30*168-19];
for(const [i,h] of waveHours.entries()){
 const group=i===3?out.selected.encounters:scheduledVisit(firstPlan).groups.best;
 for(const c of group){
   const j=c.items.find(s=>s.name==="Blood count");
   const key=j.site+"/"+(h+j.start);
   events.set(key,(events.get(key)??0)+1);
 }
}
// Independent hourly inventory with a separate expiration time for each pack.
function brute(settings,keep,packs,summaryOnly=false){
 const {life,background,interval}=settings;
 const rows=[];
 for(const site of ["Harbor","Valley","Ridge"]){
   let shelf=[],row;
   for(let t=waveHours[0];t<=replay.absoluteHour;t++){
     if(waveHours.includes(t)){
       row={site,opening:shelf.length,received:packs,used:0,missed:0,otherUsed:0,otherMissed:0,expired:0,discarded:0};
       rows.push(row);
     }
     while(shelf[0]<=t){row.expired++;shelf.shift();}
     if(waveHours.includes(t)){
       if(!keep){row.discarded=shelf.length;shelf=[];}
       for(let n=0;n<packs;n++)shelf.push(t+life);
     }
     const starts=events.get(site+"/"+t)??0;
     for(let k=0;k<starts;k++)shelf.length?(shelf.shift(),row.used++):row.missed++;
     if(t>waveHours[0]&&(t-waveHours[0])%interval===0){
       for(let k=0;k<background[site];k++)shelf.length?(shelf.shift(),row.otherUsed++):row.otherMissed++;
     }
     if(summaryOnly&&(row.missed||row.otherMissed))return false;
     row.closing=shelf.length;
   }
 }
 return summaryOnly?true:rows;
}
for(const [interval,life,packs] of [[168,5000,6],[1,1,3],[672,1344,25],[167,2000,10],[24,100,1],[336,5000,60]]){
 const settings={interval,life,packs,background:{Harbor:1,Valley:2,Ridge:3}};
 const data=visitStock(replay,out,settings);
 for(const key of ["independent","carried"]){
   const expected=brute(settings,key==="carried",packs);
   assert.deepEqual([0,1,2].flatMap(i=>data[key].map(w=>w.ledger[i])),expected);
   if(life===5000){
     let n=0;
     while(n<=1000&&!brute(settings,key==="carried",n,true))n++;
     assert.equal(n,data.minimum[key]);
   }
 }
}
for(const invalid of [null,{}, {Harbor:0,Valley:0,Ridge:-1},{Harbor:0,Valley:0,Ridge:0,extra:1}])
 assert.throws(()=>visitStock(replay,out,{packs:6,life:5000,background:invalid}),RangeError);
for(const n of [0,0.5,1681,NaN])assert.throws(()=>run(1,n),RangeError);
console.log("Hourly inventory, lifetime ties, competing demand, invalid inputs and exhaustive minimum comparisons passed");
