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
const result=surgeProjection(input,out,choice);
assert.equal(result.arrival,19);
assert.equal(result.networkHour,43);
assert.equal(result.baseline.release,104);
assert.equal(result.selected.release,47);
for(const hour of [0,46,47,103,104,168]){
 let reads=0;
 const replay=surgeProjection(input,out,{...choice,hour},(n,w,m)=>{
   if(w===30)reads++;
   return scanReading(n,w,m);
 });
 assert.equal(reads,Number(hour>=47)+Number(hour>=104));
 for(const [plan,release] of [[replay.baseline,104],[replay.selected,47]]){
   assert.equal(plan.snapshot.anchor.week,hour>=release?30:20);
   assert.equal(plan.snapshot.history.at(-1).observed,hour>=release?281:null);
 }
 assert.equal(JSON.stringify(replay.baseline.snapshot.forecast)===JSON.stringify(replay.selected.snapshot.forecast),hour<47||hour>=104);
}
const partial={...input,cases:input.cases.map((c,i)=>i?c:{...c,budget:0})};
const plans=surgePlan(partial,access);
assert.equal(surgeProjection(partial,plans,{...choice,number:1}).selected.snapshot.scanStatus,"Unassigned");
assert.equal(surgeProjection(partial,plans,choice).selected.release,plans.selected.encounters.at(-1).items.find(s=>s.name==="Ultrasound").finish-19);
assert.equal(surgeProjection(input,out,{...choice,visit:2,hour:168}).selected.snapshot.scanStatus,"No recorded value");
for(const change of [{hour:169},{number:0},{name:"unknown"},{metric:"unknown"},{visit:4}]){
 assert.throws(()=>surgeProjection(input,out,{...choice,...change}));
}
console.log("Release boundaries, hidden readings, missing scans and original queue numbers passed");
