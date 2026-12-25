"use strict";
const assert=require("node:assert/strict");
const {periodStudy,periodWindow}=require("../src/periods");
const {networkOnly,periodPackets,siteSummary,earlyScanMonitor,poolSites}=require("../src/cohort");
const opts={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false,changedSites:1};
const d=periodStudy(opts);
assert.deepEqual(d.rounds[0].current[0],networkOnly({...opts,changedSites:0}).pooled);
const late=periodStudy({...opts,late:true},1,1);
for(const r of late.rounds){
 assert.deepEqual(r.current,r.rolling);
 assert.equal(r.confirmed[1].growth.status,"Unknown");
}
assert.equal(d.rounds[0].confirmed[1].noise.status,"Unknown");
assert.equal(d.rounds[3].confirmed[1].noise.status,"Flagged");
assert.deepEqual(periodStudy(opts,1).rounds.slice(0,3),d.rounds.slice(0,3));
assert.deepEqual(d.rounds.map(r=>r.changedSites),[0,0,1,1,1,1]);
for(const r of d.rounds){
 assert.equal(r.rolling[0].noise.trainingCount,2048);
 assert.equal(r.rolling[0].noise.currentCount,2048*Math.min(2,r.period));
 const seed=r.period===1?opts.seed:(opts.seed+Math.imul(0x6d2b79f5,r.period*8192*16))>>>0;
 const other=networkOnly({...opts,seed,changedSites:r.changedSites});
 const p=periodPackets({...opts,changedSites:r.changedSites},r.period);
 assert.deepEqual(p.map(x=>x.current),other.packets.map(x=>x.current));
}
const scans=n=>[18,24,28].map(week=>({week,release:week*168+1,status:"Available",observed:week*7+(week===24?n:0)}));
const hist=[1,2,3,4].map(scans),a=[3,4,5].map(scans),b=[12,14,15,16,17].map(scans);
const packet=x=>siteSummary(1,opts.metric,hist,x);
const pooled=poolSites(periodWindow([[packet(a)],[packet(b)]]));
const direct=earlyScanMonitor(opts.metric,hist,[...a,...b]);
for(const key of ["noise","growth"]){
 assert.ok(Math.abs(pooled[key].distance-direct[key].distance)<1e-10);
 assert.equal(pooled[key].trainingCount,4);
 assert.equal(pooled[key].currentCount,8);
}
const invalid=packet(b);
invalid.history.noise.mean+=1;
assert.throws(()=>periodWindow([[packet(a)],[invalid]]),RangeError);
for(const pair of [[-1,2],[5,2],[4,0],[4,7],[4,1.5]])assert.throws(()=>periodStudy(opts,...pair),RangeError);
console.log("Period separation, historical counts, direct aggregation, timing and missing signals passed");
if(process.argv.includes("--repeat")){
 for(const duration of [0,1,4]){
   const totals={};
   for(let seed=30000;seed<30128;seed++){
     const {rounds}=periodStudy({...opts,seed},duration);
     for(const method of ["current","rolling","confirmed"]){
       const t=totals[method]??={any:0,first:0,during:0,after:0,growth:0};
       const hit=(r,key="noise")=>r[method][1][key].status==="Flagged";
       t.any+=Number(rounds.some(r=>r[method].some(s=>s.noise.status==="Flagged"||s.growth.status==="Flagged")));
       t.first+=Number(hit(rounds[2]));
       t.during+=Number(rounds.some(r=>r.changedSites&&hit(r)));
       t.after+=Number(rounds.some(r=>r.period>2+duration&&hit(r)));
       t.growth+=Number(rounds.some(r=>r.changedSites&&hit(r,"growth")));
     }
   }
   console.log(duration,totals);
 }
}
