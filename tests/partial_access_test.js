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
const {splitPacks}=require("../src/visit_stock");
const sites=["Harbor","Valley","Ridge"];
const weights=(Harbor,Valley,Ridge)=>({Harbor,Valley,Ridge});
assert.deepEqual(splitPacks(33,weights(68,20,21)),weights(21,6,6));
assert.deepEqual(splitPacks(2,weights(0,0,0)),weights(1,1,0));
assert.deepEqual(splitPacks(2001,weights(100,0,0)),weights(1000,501,500));
assert.deepEqual(splitPacks(2950,weights(1000,100,1)),weights(1000,1000,950));
for(let n=0;n<=3000;n++){
 const split=Object.values(splitPacks(n,weights(1000,13,7)));
 assert.equal(split.reduce((a,b)=>a+b),n);
 assert.ok(split.every(v=>Number.isInteger(v)&&v>=0&&v<=1000));
}
for(const n of [-1,3001,NaN,0.1])assert.throws(()=>splitPacks(n,weights(1,1,1)),RangeError);
// Independent chronological ledger for the default long-lived stock.
const due=[weights(3,0,0),weights(3,0,0),weights(3,0,0),weights(59,20,21)];
const hours=[12*168,20*168,26*168,30*168-19];
for(const key of ["independent","carried"]){
 const s=study[key];
 for(const r of [...s.access,s.adaptive]){
   if(r.packs)assert.equal(Object.values(r.packs).reduce((a,b)=>a+b),s.capped.total);
   const starts=weights(0,0,0);
   let missed=0,other=0;
   for(const trial of study.evaluation){
     const run=trial[key][r.field],previous={...starts},before=missed,priorOther=other;
     for(const site of sites){
       let balance=0;
       for(let i=0;i<4;i++){
         const d=run.decisions?.[i];
         const usable=key==="carried"?balance:0;
         if(d){
           assert.equal(d.usable[site],usable);
           assert.equal(d.scheduled[site],due[i][site]);
           assert.equal(d.start,hours[i]);
           assert.equal(Object.values(d.packs).reduce((n,v)=>n+v,0),s.capped.total);
           assert.deepEqual(d.packs,require("../src/visit_stock").redirectPacks(s.capped.packs,d.usable,d.scheduled));
         }
         balance=usable+(d?d.packs:r.packs)[site];
         // At the final wave a competing request occurs 19 hours after opening.
         const jobs=i<3?Array.from({length:due[i][site]},(_,n)=>hours[i]+n):
           out.selected.encounters.flatMap(c=>c.items.filter(j=>j.name==="Blood count"&&j.site===site)
             .map(j=>hours[i]+j.start)).filter(t=>t<=replay.absoluteHour);
         const requests=jobs.map(t=>[t,0]);
         for(let k=1;k<=18;k++){
           const t=hours[0]+168*k;
           if(t>=hours[i]&&t<(hours[i+1]??Infinity)&&extraDemand(options,trial.trial,site,k+study.offset))requests.push([t,1]);
         }
         requests.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
         for(const [,isOther] of requests){
           if(balance){balance--;if(!isOther)starts[site]++;}
           else if(isOther)other++;
           else missed++;
         }
       }
     }
     for(const site of sites)assert.equal(starts[site]-previous[site],run.starts[site]);
     assert.equal(missed-before,run.missed);
     assert.equal(other-priorOther,run.short);
   }
   assert.equal(r.missed,missed);
   assert.equal(r.otherShort,other);
   for(const k of sites)assert.equal(starts[k],r.sites[k].started);
   assert.equal(r.gained-r.lost,r.available-s.budgeted.available);
 }
}
assert.deepEqual(study.carried.access.map(r=>r.missed),[3,3534,160]);
assert.deepEqual(study.carried.access.map(r=>r.available),[126,128,71]);
console.log("All totals 0–3000, saturation, absent demand and eight second-set inventory replays passed");
