const assert=require("node:assert/strict");
const {supplyReplay}=require("../src/supply_replay");
const {access}=require("../src/trajectory");
const {surgePlan}=require("../src/surge");
const lanes={Harbor:2,Valley:1,Ridge:1};
const example={encounters:Array.from({length:6},(_,i)=>{
 const start=Math.floor(i/2);
 return {caseNumber:i+1,due:5,complete:start+2,items:[{name:"Blood count",site:"Harbor",start,eligible:0,hours:2}]};
})};
const delay=supplyReplay(example,lanes,{opening:0,depot:5,dispatch:2});
assert.deepEqual(delay.rows.map(r=>r.start),[3,3,4,4,5,null]);
assert.deepEqual([delay.onTime,delay.newLate,delay.unfilled,delay.lostOnTime],[2,3,1,4]);
assert.equal(delay.rows.at(-1).complete,null);
assert.equal(supplyReplay(example,lanes,{opening:0,depot:6,dispatch:0}).minimumOpening,2);
for(const bad of [NaN,-1,0.5,1001])assert.throws(()=>supplyReplay(example,lanes,{opening:bad,depot:1,dispatch:0}));
const required=access("Harbor",24).map(s=>s.name);
const cases=Array.from({length:50},(_,i)=>({origin:Object.keys(lanes)[i%3],arrival:i%8,budget:i%9?40:0,deadline:24,required}));
const {selected,unavailable}=surgePlan({cases,lanes,delay:0,outage:null},access);
const original=structuredClone(selected);
for(const depot of [0,8,20,49])for(const dispatch of [0,3,8,168]){
 const run=opening=>supplyReplay(selected,lanes,{opening,dispatch,depot});
 const preserved=result=>result.rows.every(r=>r.start===r.planned);
 const min=run(0).minimumOpening;
 assert.ok(preserved(run(min)));
 if(min)assert.ok(!preserved(run(min-1)));
 for(const opening of [0,2,7,50]){
   const r=run(opening);
   assert.equal(r.remaining+r.ledger.reduce((n,s)=>n+s.ship,0),depot);
   assert.equal(r.onTime+r.priorLate+r.newLate+r.unfilled+unavailable.length,cases.length);
   assert.equal(r.onTime+r.lostOnTime,selected.encounters.length-selected.late);
   for(const s of r.ledger){
     const site=r.rows.filter(row=>row.site===s.site);
     assert.equal(s.used+s.missing,site.length);
     assert.equal(s.used,Math.min(opening,site.length)+s.ship);
     const slots=new Map();
     for(const row of site){
       if(row.source===null){assert.equal(row.complete,null);continue;}
       const ready=row.source==="Depot"?s.arrival:0;
       let t=Math.max(ready,row.planned);
       while(slots.get(t)===lanes[s.site])t++;
       assert.equal(row.start,t);
       slots.set(t,(slots.get(t)||0)+1);
     }
   }
 }
}
assert.deepEqual(selected,original);
console.log("Inventory, deadline, capacity, arrival boundary and minimum opening checks passed");
