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
const study=deliveryStudy(replay,out,settings,options,122);
const {siteAllocation}=require("../src/visit_stock");
function brute(levels,target,floors){
 let best=null;
 for(let Harbor=0;Harbor<=4;Harbor++)for(let Valley=0;Valley<=4;Valley++)for(let Ridge=0;Ridge<=4;Ridge++){
   const packs={Harbor,Valley,Ridge},keys=Object.keys(packs);
   const ok=(r,k)=>r[k]!==null&&r[k]<=packs[k];
   if(keys.some(k=>levels.filter(r=>ok(r,k)).length<floors[k]))continue;
   const covered=levels.filter(row=>keys.every(k=>ok(row,k))).length;
   if(covered<target)continue;
   const total=Harbor+Valley+Ridge;
   if(!best||total<best.total||total===best.total&&covered>best.covered)best={packs,total,covered};
 }
 return best;
}
let seed=52,found=0;
function draw(n){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return Math.floor(seed/4294967296*n);
}
const level=()=>draw(10)?draw(5):null;
for(let i=0;i<1000;i++){
 const levels=Array.from({length:7},()=>({Harbor:level(),Valley:level(),Ridge:level()}));
 const floors={Harbor:draw(8),Valley:draw(8),Ridge:draw(8)},target=1+draw(7);
 const expected=brute(levels,target,floors);
 if(expected)found++;
 assert.deepEqual(siteAllocation(levels,target,floors),expected);
}
assert.ok(found>100&&found<900);
// A local threshold can be set by a history that is infeasible elsewhere.
const partial=[{Harbor:1,Valley:1,Ridge:1},{Harbor:4,Valley:null,Ridge:3}];
const floors={Harbor:2,Valley:1,Ridge:2};
assert.deepEqual(siteAllocation(partial,1,floors),{packs:{Harbor:4,Valley:1,Ridge:3},total:8,covered:1});
assert.equal(siteAllocation(partial,1,{...floors,Valley:2}),null);
for(const bad of [null,{}, {...floors,Ridge:129},{...floors,Valley:0.1},{...floors,x:1}])
 assert.throws(()=>deliveryStudy(replay,out,settings,options,122,bad),RangeError);
assert.equal(study.carried.constrained.total,35);
assert.equal(study.carried.limited.covered,127);
assert.equal(study.carried.limited.shortBySite.Valley,1);
const relaxed=deliveryStudy(replay,out,settings,options,122,{Harbor:0,Valley:0,Ridge:0});
for(const k of ["independent","carried"]){
 assert.deepEqual(relaxed[k].constrained,study[k].allocation);
 assert.deepEqual(relaxed[k].limited,study[k].allocated);
 assert.deepEqual(relaxed[k].allocation,study[k].allocation);
}
console.log("1000 comparisons with complete enumeration passed,",found,"feasible. Local-only thresholds and held-out outcomes passed");
