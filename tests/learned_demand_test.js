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
const run=(chance,prior=4,cap=33,opts=options)=>deliveryStudy(replay,out,{...settings,life:660},opts,122,undefined,cap,chance,prior);
const correct=run(20),low=run(0),empty=run(20,0,0),silent=run(80,0,33,{...options,extra:0});
assert.equal(correct.carried.learned.missed,7580);
assert.equal(low.carried.learned.missed,7614);
assert.deepEqual(correct.thresholds,low.thresholds);
assert.equal(empty.carried.learned.available,0);
for(const study of [correct,low,empty,silent]){
 const opts=study===silent?{...options,extra:0}:options;
 let under=0,over=0;
 for(const trial of study.evaluation){
   const decisions=trial.carried.learned.decisions;
   for(const [i,d] of decisions.entries()){
     const end=Math.min(d.start+660,decisions[i+1]?.start??replay.absoluteHour+1);
     for(const site of sites){
       const w=d.windows[site];
       let intervals=0,events=0,ticks=0,actual=0;
       for(let k=1;k<=18;k++){
         const hour=12*168+168*k;
         const requested=extraDemand(opts,trial.trial,site,k+study.offset);
         if(hour<d.start&&opts.extra>0){intervals++;if(requested)events++;}
         if(hour>=d.start&&hour<end){ticks++;actual+=requested;}
       }
       const percent=intervals?(study.forecastChance*study.prior+100*events)/(study.prior+intervals):study.forecastChance;
       assert.deepEqual(w.history,{events,intervals,percent});
       assert.equal(w.actual,actual);
       assert.equal(w.expected,Math.floor(ticks*opts.extra*percent/100+0.5+1e-10));
       assert.deepEqual(w.history,trial.independent.learned.decisions[i].windows[site].history);
       assert.equal(w.actual,trial.carried.projected.decisions[i].windows[site].actual);
       under+=Math.max(0,actual-w.expected);
       over+=Math.max(0,w.expected-actual);
     }
   }
 }
 assert.equal(study.carried.learned.under,under);
 assert.equal(study.carried.learned.over,over);
}
assert.equal(empty.evaluation[0].carried.learned.decisions[1].windows.Harbor.history.intervals,7);
for(const n of [-1,0.5,129,NaN])assert.throws(()=>run(20,n),RangeError);
console.log("Prior-only demand reconstruction, same-hour exclusion, zero supply, unobservable events and forecast error passed");
