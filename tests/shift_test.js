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
assert.equal(data.change.firstUpdate,26);
assert.deepEqual(data.change.visits.slice(0,2).map(v=>v.before===v.after),[true,true]);
assert.ok(data.change.visits[2].after>data.change.visits[2].before);
const original=run(null);
assert.deepEqual(original.thresholds,data.thresholds);
for(const key of ["independent","carried"]){
 assert.deepEqual(original[key].splits,data[key].splits);
 for(const t of data.evaluation){
   const prior=original.evaluation[t.trial][key];
   for(const [method,base] of [["shiftedFixed","projected"],["shiftedLearned","learned"]]){
     const changed=t[key][method];
     assert.deepEqual(prior[base],t[key][base]);
     for(let i=0;i<2;i++)assert.deepEqual(changed.decisions[i].packs,prior[base].decisions[i].packs);
     const balance={Harbor:0,Valley:0,Ridge:0},history={Harbor:0,Valley:0,Ridge:0};
     let missed=0,short=0,available=false;
     for(const [i,d] of changed.decisions.entries()){
       const end=changed.decisions[i+1]?.start??replay.absoluteHour+1;
       for(const k of sites){
         const w=d.windows[k];
         if(method==="shiftedLearned"){
           assert.equal(w.history.events,history[k]);
           if(k!=="Ridge")assert.deepEqual(w.history,prior[base].decisions[i].windows[k].history);
         }
         if(key==="independent")balance[k]=0;
         assert.equal(balance[k],d.usable[k]);
         balance[k]+=d.packs[k];
         const events=i<3?(k==="Harbor"?[0,1,2].map(h=>[d.start+h,0]):[]):
           out.selected.encounters.flatMap(c=>c.items.filter(j=>j.name==="Blood count"&&j.site===k&&d.start+j.start<end)
             .map(j=>[d.start+j.start,c.caseNumber]));
         let requests=0;
         for(let n=1;n<=18;n++){
           const h=168*(12+n);
           if(h<d.start||h>=end)continue;
           const opts=k==="Ridge"&&n>=8?{...options,chance:90}:options;
           if(extraDemand(opts,t.trial,k,n+data.offset)){events.push([h,-1]);history[k]++;requests++;}
         }
         assert.equal(w.actual,requests);
         for(const [,id] of events.sort((a,b)=>a[0]-b[0]||b[1]-a[1])){
           if(id===100)available=balance[k]>0;
           if(balance[k])balance[k]--;else if(id===-1)short++;else missed++;
         }
       }
     }
     assert.equal(changed.missed,missed);
     assert.equal(changed.short,short);
     assert.equal(changed.status,available?"Available":"No pack");
   }
 }
}
assert.equal(data.carried.stress.fixed.missed,118);
assert.equal(data.carried.stress.learned.missed,42);
const late=run({...shift,tick:19});
assert.equal(late.change.reached,false);
for(const t of late.evaluation)assert.deepEqual(t.carried.learned,t.carried.shiftedLearned);
const silent=run(shift,5000,{...options,extra:0});
assert.equal(silent.change.firstUpdate,null);
const all=run({site:"All",tick:1,chance:100});
for(const t of all.evaluation)for(const w of Object.values(t.carried.shiftedLearned.decisions[1].windows))
 assert.equal(w.history.events,7);
for(const bad of [{site:"other"},{tick:0},{chance:101},{tick:1.5}])assert.throws(()=>run({...shift,...bad}),RangeError);
console.log("512 paired stress replays, dispatch isolation, unchanged fits, scope and boundary cases passed");
