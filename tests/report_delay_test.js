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
function check(opts,maxHours){
 const config={...choice,priorPlans,...opts};
 const replay=surgeProjection(input,out,config);
 const study=reportDelayStudy(replay,maxHours);
 const delayed=structuredClone(out);
 const keys=["baseline","selected"];
 const samples=[];
 for(let delay=0;delay<=maxHours;delay++){
   const matches=study.groups.filter(g=>g.from<=delay&&delay<=g.to);
   assert.equal(matches.length,1);
   const direct=surgeProjection(input,delayed,config);
   samples.push(direct);
   for(const key of keys){
     const {scanStatus,anchor,forecast}=direct[key].snapshot;
     assert.deepEqual(matches[0][key],{status:scanStatus,anchor,forecast});
     delayed[key].encounters.find(e=>e.caseNumber===100).items.find(j=>j.name==="Ultrasound").finish++;
   }
 }
 for(const key of keys){
   assert.equal(study[key].available,samples.filter(s=>s[key].snapshot.scanStatus==="Available").length);
   for(const f of study[key].forecasts){
     const values=samples.map(s=>s[key].snapshot.forecast.find(r=>r.week===f.week)?.center).filter(Number.isFinite);
     assert.equal(f.count,values.length);
     if(values.length<samples.length)assert.equal(f.mean,null);
     else assert.ok(Math.abs(f.mean-values.reduce((a,b)=>a+b,0)/samples.length)<1e-9);
   }
 }
 return study;
}
const example=check({hour:47},24);
assert.equal(example.selected.available,1);
assert.equal(example.baseline.available,0);
console.log(example.baseline,example.selected);
check({hour:104},0);
check({hour:104},60);
check({hour:46},168);
const sparse=check({hour:50,priorPlans:priorPlans.map(p=>({...p,budget:0}))},5);
assert.ok(sparse.selected.forecasts.some(f=>f.count===4&&f.mean===null));
check({hour:52,name:"Clover",metric:"Femur Length"},8);
check({hour:55,visit:2,priorPlans:priorPlans.slice(0,2)},10);
for(const invalid of [-1,169,0.2,NaN,null])assert.throws(()=>reportDelayStudy(null,invalid),RangeError);
console.log("Delay groups agree with direct hourly report replays.");
const {forecastBacklog}=require("../src/surge_projection");
{
 const encounters=[5,4,5,9].map((finish,i)=>({caseNumber:i+1,arrival:i===3?6:0,items:[{name:"Ultrasound",finish}]}));
 const plan={encounters};
 const groups=["No recorded value","Pending"].map((status,i)=>{
   const branch={status,anchor:{week:20}};
   return {from:i,to:i?2:0,count:i?2:1,baseline:branch,selected:branch};
 });
 const run=()=>forecastBacklog({baseline:plan,selected:plan},{networkHour:5,choice:{number:1}},{maxHours:2,total:3,groups});
 const before=run();
 for(const b of before.rows){
   assert.equal(b.arrived,3);
   const draws=[],joint=[];
   for(let d=0;d<3;d++){
     if((b.status==="Pending")!==(d>0))continue;
     const count=(x,y)=>Number(d>0)+Number(4+x>5)+Number(5+y>5);
     joint.push(count(d,d));
     for(let x=0;x<3;x++)for(let y=0;y<3;y++)draws.push(count(x,y));
   }
   assert.deepEqual(b.histogram,[0,1,2,3].map(k=>joint.filter(v=>v===k).length));
   for(const [values,summary] of [[joint,b.shared],[draws,b.independent]]){
     assert(Math.abs(summary.mean-values.reduce((x,y)=>x+y)/values.length)<1e-12);
     assert.equal(summary.p95,values.sort((a,b)=>a-b)[Math.ceil(.95*values.length)-1]);
   }
 }
 encounters[3].items=[];
 assert.deepEqual(run(),before);
}
