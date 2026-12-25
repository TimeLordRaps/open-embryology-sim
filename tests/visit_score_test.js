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
const {combineVisibleScans,interval}=require("../src/velocity");
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,[a,b].join(" vs "));
const opts={...choice,name:"Clover",hour:50,priorPlans};
const replay=surgeProjection(input,out,opts);
const {preVisitEstimate,scoreVisit}=require("../src/velocity");
const {measurements}=require("../src/growth");
const cutoff=32*168;
const week24=replay.earlier.at(-1);
const hidden={...week24,release:cutoff,get observed(){throw Error("late read");}};
const before=preVisitEstimate(choice.metric,[...replay.earlier.slice(0,-1),hidden],32,5);
assert.deepEqual(before.inputs,[18]);
assert.deepEqual(before.combined,before.latest);
const onTime=preVisitEstimate(choice.metric,[...replay.earlier.slice(0,-1),{...week24,release:cutoff-1}],32,5);
assert.deepEqual(onTime.inputs,[18,24]);
const pending=scoreVisit(onTime,{week:32,status:"Available",release:cutoff+1,get observed(){throw Error("future read");}},cutoff);
assert.equal(pending.status,"Reading unavailable");
assert.equal(pending.observed,undefined);
const run=r=>reportDelayStudy(r,6,0,false,5,true);
const d=run(replay);
assert.equal(d.selected.check.count,4);
assert.deepEqual(d.baseline.check,{count:0,combined:null,latest:null});
const changed=run(surgeProjection(input,out,opts,(n,w,m)=>w===32?307:scanReading(n,w,m)));
const original=d.groups[0].selected.check,other=changed.groups[0].selected.check;
assert.deepEqual(original.estimate,onTime);
assert.deepEqual(original.estimate,other.estimate);
for(const key of ["combined","latest"])near(other[key].error-original[key].error,12);
assert.deepEqual(d.groups[1].selected.check,changed.groups[1].selected.check);
const varied=reportDelayStudy(replay,6,16,false,5,true);
assert.equal(varied.selected.check.count,12);
for(const key of ["combined","latest"]){
 const explicit=[];
 for(const g of varied.groups)if(g.selected.check.status==="Scored"){
   for(let i=g.from;i<=g.to;i++)explicit.push(g.selected.check[key].absolute);
 }
 near(varied.selected.check[key],explicit.reduce((a,b)=>a+b,0)/explicit.length);
}
for(const metric of measurements){
 const s=run(surgeProjection(input,out,{...opts,metric}));
 const e=s.groups[0].selected.check.estimate;
 const a=interval(metric,18,24),b=interval(metric,24,28),c=interval(metric,28,32);
 const first=scanReading("Clover",18,metric)+6*a.mean,second=scanReading("Clover",24,metric);
 const v=25+36*a.spread**2,q=16*(b.spread**2+c.spread**2);
 const mean=(25*first+v*second)/(25+v);
 near(e.combined.mean,mean+4*(b.mean+c.mean));
 near(e.latest.mean,second+4*(b.mean+c.mean));
 near(e.combined.deviation**2,q+25+25*v/(25+v));
 near(e.latest.deviation**2,q+50);
 console.log(metric,s.selected.check);
}
