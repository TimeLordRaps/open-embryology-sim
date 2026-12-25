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
const {reportDelayStudy}=require("../src/surge_projection");
const priorPlans=Array.from({length:3},()=>({...firstPlan}));
const {scenarios}=require("../src/velocity");
const config={...choice,hour:50,priorPlans};
const replay=surgeProjection(input,out,config);
const saved=structuredClone(replay);
const study=reportDelayStudy(replay,6,0,false,5);
const original=reportDelayStudy(replay,6);
assert.deepEqual(study,reportDelayStudy(replay,6,0,false,5));
assert.deepEqual(saved,replay);
for(const key of ["baseline","selected"]){
 const queue=structuredClone(out);
 const raw=new Map();
 for(let hour=0;hour<=6;hour++){
   const snap=surgeProjection(input,queue,config)[key].snapshot;
   scenarios(config.metric,snap.history,snap.step,snap.seed,0,5,(week,values)=>{
     if(!raw.has(week))raw.set(week,[]);
     raw.get(week).push(...values);
   });
   queue[key].encounters.find(e=>e.caseNumber===100).items.find(j=>j.name==="Ultrasound").finish++;
 }
 assert.equal(raw.size,2);
 for(const [i,row] of study[key].forecasts.entries()){
   const all=raw.get(row.week).sort((a,b)=>a-b);
   assert.equal(all.length,14000);
   assert.deepEqual(row.band,{low:all[1399],high:all[12599]});
   assert.deepEqual(row.fixed,original[key].forecasts[i].band);
   assert.equal(row.mean,original[key].forecasts[i].mean);
 }
}
console.log(study.selected.forecasts[0]);
const clover=surgeProjection(input,out,{...config,name:"Clover",metric:"Femur Length"});
for(const shared of [true,false]){
 const incomplete=reportDelayStudy(clover,6,16,shared,2.5);
 assert.ok(incomplete.selected.forecasts.length);
 for(const row of incomplete.selected.forecasts){
   assert.equal(row.mean,null);
   assert.equal(row.band,null);
   assert.equal(row.fixed,null);
 }
 const mixed=reportDelayStudy(clover,6,12,shared,2.5);
 assert.equal(mixed.selected.withoutAnchor,0);
 assert.deepEqual(mixed.selected.forecasts.map(f=>[f.week,f.count,f.band]),
   [[34,3,null],[36,11,null],[38,3,null],[40,11,null]].map(([w,n,b])=>[w,shared?n:2*n,b]));
 const complete=reportDelayStudy(clover,6,8,shared,2.5);
 assert.ok(complete.selected.forecasts.some(f=>f.band));
}
for(const n of [NaN,-1,10.01,null,"1",Infinity])assert.throws(()=>reportDelayStudy(replay,0,0,false,n),RangeError);
console.log("Pooled ranks match ungrouped hourly draws, fixed reference and missing coverage passed");
