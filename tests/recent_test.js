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
const {stockEnsemble,extraDemand}=require("../src/visit_stock");
const settings={packs:6,life:5000,interval:168,background:{Harbor:0,Valley:0,Ridge:0}};
const options={seed:42,extra:1,chance:20,shared:false};
const {deliveryStudy}=require("../src/visit_stock");
const sites=["Harbor","Valley","Ridge"];
const run=(shift,life=5000,opts=options)=>deliveryStudy(replay,out,{...settings,life},opts,122,undefined,33,20,4,shift);
const shift={tick:8,chance:90,site:"Ridge"};
const data=run(shift);
const six=run({...shift,window:6});
assert.deepEqual(six.thresholds,data.thresholds);
for(const result of [data,six]){
 const size=result.change.window;
 for(const t of result.evaluation)for(const key of ["carried","independent"]){
   const pair=t[key];
   for(const method of ["recent","shiftedRecent"]){
     for(const [i,d] of pair[method].decisions.entries()){
       if(d.start<=168*20)assert.deepEqual(d.packs,pair.recent.decisions[i].packs);
       for(const site of sites){
         const ticks=Array.from({length:18},(_,i)=>i+1).filter(n=>168*(12+n)<d.start).slice(-size);
         const events=ticks.filter(n=>{
           const changed=method==="shiftedRecent"&&site===shift.site&&n>=shift.tick;
           return extraDemand(changed?{...options,chance:90}:options,t.trial,site,n+result.offset);
         }).length;
         const h=d.windows[site].history;
         assert.equal(h.intervals,ticks.length);
         assert.equal(h.events,events);
         assert.ok(Math.abs(h.percent-(80+100*events)/(4+ticks.length))<1e-9);
       }
     }
   }
 }
}
assert.deepEqual(data.change.halfway,{full:null,recent:{week:30,hours:1661}});
assert.deepEqual(six.change.halfway.recent,{week:26,hours:1008});
assert.equal(data.carried.stress.recent.missed,44);
assert.equal(six.carried.stress.recent.missed,18);
const long=run({...shift,window:100});
for(const t of long.evaluation)for(const key of ["carried","independent"]){
 assert.deepEqual(t[key].recent,t[key].learned);
 assert.deepEqual(t[key].shiftedRecent,t[key].shiftedLearned);
}
const down=run({...shift,chance:0,window:6},5000,{...options,chance:90});
assert.equal(down.change.halfway.recent.week,26);
for(const result of [run({...shift,chance:20}),run({...shift,tick:19}),run(shift,5000,{...options,extra:0})])
 assert.deepEqual(result.change.halfway,{full:null,recent:null});
for(const window of [null,0,-1,2.5,10001])assert.throws(()=>run({...shift,window}));
console.log("Rolling history reconstruction, timing, reversals and limits passed");
if(process.argv.includes("--sensitivity")){
 const totals=[0,0,0,0,0,0];
 let wins=0;
 for(let seed=100;seed<116;seed++){
   const evaluate=window=>run({...shift,window},5000,{...options,seed}).carried;
   const a=evaluate(4),b=evaluate(6);
   assert.deepEqual(a.learned,b.learned);
   assert.deepEqual(a.stress.learned,b.stress.learned);
   const row=[a.learned,a.stress.recentBaseline,b.stress.recentBaseline,
     a.stress.learned,a.stress.recent,b.stress.recent].map(x=>x.missed);
   row.forEach((n,i)=>totals[i]+=n);
   if(row[5]<row[3])wins++;
 }
 console.log({steady:totals.slice(0,3),changed:totals.slice(3),sixBeatsFullAfterChange:wins});
}
