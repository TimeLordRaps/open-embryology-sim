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
const {dispatchWindow}=require("../src/visit_stock");
const lots=[{expires:15,left:2},{expires:12,left:2},{expires:10,left:1}];
const copy=structuredClone(lots);
assert.deepEqual(dispatchWindow(lots,[10,12,13,15,16],10,6),
 {freshUntil:16,matched:3,expired:1,late:1,effective:3,reachable:4});
assert.deepEqual(lots,copy);
const sites=["Harbor","Valley","Ridge"];
for(const life of [12,660,5000]){
 const study=deliveryStudy(replay,out,{...settings,life},options,122);
 const r=study.carried.expiration;
 assert.equal(r.missed,life===12?8960:life===660?7666:1);
 if(life===660){
   assert.equal(r.available,103);
   assert.equal(study.carried.adaptive.missed,7622);
   assert.equal(study.carried.adaptive.available,0);
 }
 if(life===5000)assert.equal(r.changed,0);
 for(const trial of study.evaluation)for(const method of ["expiration","projected","learned"]){
   const actual=trial.carried[method];
   const stock={Harbor:[],Valley:[],Ridge:[]};
   let missed=0,short=0,available=false;
   for(const [i,d] of actual.decisions.entries()){
     const end=actual.decisions[i+1]?.start??replay.absoluteHour+1;
     assert.equal(Object.values(d.packs).reduce((a,b)=>a+b),study.carried.capped.total);
     for(const site of sites){
       const jobs=i<3?(site==="Harbor"?[0,1,2]:[]):out.selected.encounters.flatMap(c=>c.items.filter(j=>
         j.name==="Blood count"&&j.site===site&&d.start+j.start<end).map(j=>j.start)).sort((a,b)=>a-b);
       let shelf=stock[site].filter(e=>e>d.start);
       assert.equal(shelf.length,d.usable[site]);
       let matched=0,expired=0;
       const projected=shelf.slice();
       const expectedJobs=jobs.slice();
       if(method!=="expiration"){
         const rate=method==="learned"?d.windows[site].history.percent/100:0.2;
         const rounded=n=>Math.floor(n*rate+0.5+1e-10);
         let ticks=0,realized=0;
         for(let k=1;k<=18;k++){
           const hour=12*168+k*168;
           if(hour<d.start||hour>=end||hour>=d.start+life)continue;
           ticks++;
           if(rounded(ticks)>rounded(ticks-1))expectedJobs.push(hour-d.start);
           realized+=extraDemand(options,trial.trial,site,k+study.offset);
         }
         assert.equal(d.windows[site].actual,realized);
         assert.equal(d.windows[site].expected,rounded(ticks));
       }
       for(const h of expectedJobs.sort((a,b)=>a-b)){
         while(projected.length&&projected[0]<=d.start+h){projected.shift();expired++;}
         if(projected.length){matched++;projected.shift();}
       }
       assert.equal(d.windows[site].matched,matched);
       assert.equal(d.windows[site].expired,expired);
       assert.equal(d.windows[site].late,jobs.filter(h=>h>=life).length);
       shelf.push(...Array(d.packs[site]).fill(d.start+life));
       const events=jobs.map(h=>[h+d.start,0]);
       for(let k=1;k<=18;k++){
         const hour=12*168+k*168;
         if(hour>=d.start&&hour<end&&extraDemand(options,trial.trial,site,k+study.offset))events.push([hour,1]);
       }
       for(const [hour,other] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
         while(shelf.length&&shelf[0]<=hour)shelf.shift();
         if(!other&&i===3&&site==="Ridge"&&hour===d.start+jobs.at(-1))available=shelf.length>0;
         if(shelf.length)shelf.shift();else if(other)short++;else missed++;
       }
       stock[site]=shelf;
     }
   }
   assert.equal(actual.status,available?"Available":"No pack");
   assert.equal(actual.missed,missed);
   assert.equal(actual.short,short);
 }
}
console.log("Mixed lots, exact expiry and 1152 chronological stock replays passed");
