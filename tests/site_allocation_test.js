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
function exhaustive(levels,target){
 let best=null;
 for(let Harbor=0;Harbor<=5;Harbor++)for(let Valley=0;Valley<=5;Valley++)for(let Ridge=0;Ridge<=5;Ridge++){
   const total=Harbor+Valley+Ridge;
   const covered=levels.filter(row=>!Object.values(row).includes(null)&&row.Harbor<=Harbor&&row.Valley<=Valley&&row.Ridge<=Ridge).length;
   if(covered>=target&&(!best||total<best.total||total===best.total&&covered>best.covered))
     best={packs:{Harbor,Valley,Ridge},total,covered};
 }
 return best;
}
let seed=12345;
function level(){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 return seed%7===6?null:seed%7;
}
for(let i=0;i<100;i++){
 const levels=Array.from({length:8},()=>({Harbor:level(),Valley:level(),Ridge:level()}));
 for(let target=1;target<=8;target++)assert.deepEqual(siteAllocation(levels,target),exhaustive(levels,target));
}
// Even if every site separately covers two of three histories with zero,
// a joint target of two requires supplying two sites.
const tied=[{Harbor:1,Valley:0,Ridge:0},{Harbor:0,Valley:1,Ridge:0},{Harbor:0,Valley:0,Ridge:1}];
assert.deepEqual(siteAllocation(tied,2),{packs:{Harbor:0,Valley:1,Ridge:1},total:2,covered:2});
assert.deepEqual(study.carried.allocation.packs,{Harbor:19,Valley:7,Ridge:7});
assert.equal(study.carried.allocated.covered,125);
assert.deepEqual(study.carried.allocated.shortBySite,{Harbor:0,Valley:1,Ridge:2});
// Independent cumulative-demand oracle. All lots survive the default horizon.
const starts=[12*168,20*168,26*168,30*168-19];
const {scheduledVisit}=require("../src/continuity");
for(const site of ["Harbor","Valley","Ridge"]){
 const counts=starts.map((start,i)=>{
   const group=i===3?out.selected.encounters:scheduledVisit(firstPlan).groups.best;
   return group.filter(c=>c.items.some(j=>j.name==="Blood count"&&j.site===site&&start+j.start<=replay.absoluteHour)).length;
 });
 for(const offset of [0,study.offset])for(let t=0;t<128;t++){
   const demand=counts.slice();
   for(let k=1;k<=18;k++){
     const wave=starts.findLastIndex(h=>h<=starts[0]+168*k);
     demand[wave]+=extraDemand(options,t,site,k+offset);
   }
   for(const key of ["independent","carried"]){
     const need=key==="independent"?Math.max(...demand):Math.max(...demand.map((_,i)=>
       Math.ceil(demand.slice(0,i+1).reduce((a,b)=>a+b,0)/(i+1))));
     if(!offset)assert.equal(study.thresholds[t].sites[key][site],need);
     else assert.equal(study.evaluation[t][key].allocated.shortSites.includes(site),need>study[key].allocation.packs[site]);
   }
 }
}
console.log("800 exhaustive comparisons and all site thresholds and evaluation shortage flags passed");
