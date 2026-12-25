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
const {cappedAllocation}=require("../src/visit_stock");
for(const key of ["carried","independent"])console.log(key,study[key].capped,study[key].budgeted);
const keys=["Harbor","Valley","Ridge"];
function rank(levels,target,floors,packs){
 const ok=(r,k)=>r[k]!==null&&r[k]<=packs[k];
 const local=keys.map(k=>levels.filter(t=>ok(t,k)).length);
 const covered=levels.filter(t=>keys.every(k=>ok(t,k))).length;
 const gap=Math.max(0,target-covered,...keys.map((k,i)=>floors[k]-local[i]));
 const sum=Object.values(packs).reduce((a,b)=>a+b,0);
 return gap===0?[0,sum,-covered]:[gap,-covered,-local.reduce((a,b)=>a+b,0)];
}
function order(a,b){return a[0]-b[0]||a[1]-b[1]||a[2]-b[2];}
let seed=455;
function draw(n){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return Math.floor(seed/4294967296*n);
}
function triple(fn){return Object.fromEntries(keys.map(k=>[k,fn()]));}
for(let trial=0;trial<1000;trial++){
 const levels=Array.from({length:7},()=>triple(()=>draw(12)?draw(6):null));
 const target=draw(7)+1,floors=triple(()=>draw(8)),cap=draw(16);
 const result=cappedAllocation(levels,target,floors,cap);
 const ranks=[];
 for(let Harbor=0;Harbor<=cap;Harbor++)
 for(let Valley=0;Valley<=cap-Harbor;Valley++)
 for(let Ridge=0;Ridge<=cap-Harbor-Valley;Ridge++)
   ranks.push(rank(levels,target,floors,{Harbor,Valley,Ridge}));
 assert.deepEqual(rank(levels,target,floors,result.packs),ranks.sort(order)[0]);
 assert.equal(result.total+result.reserve,cap);
 assert.ok(result.reserve>=0);
}
assert.equal(study.carried.capped.gap,2);
assert.equal(study.carried.budgeted.covered,125);
assert.equal(study.independent.capped.distributed,12);
const zero=deliveryStudy(replay,out,settings,options,122,study.floors,0);
assert.equal(zero.carried.budgeted.available,0);
assert.equal(zero.independent.capped.total,0);
assert.ok(zero.independent.budgeted.totalMissedStarts>study.independent.budgeted.totalMissedStarts);
const enough=deliveryStudy(replay,out,settings,options,122,study.floors,3000);
assert.equal(enough.carried.capped.reserve,2965);
assert.deepEqual(enough.carried.capped.packs,enough.carried.constrained.packs);
for(const cap of [3001,-1,2.5,NaN])assert.throws(()=>deliveryStudy(replay,out,settings,options,122,study.floors,cap),RangeError);
console.log("1000 complete allocation enumerations, zero, partial and excess supply passed");
