"use strict";
const assert=require("node:assert/strict");
const {periodStudy,adaptiveSignal,detectionTiming}=require("../src/periods");
const opts={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false,changedSites:1};
const step=(distance,prior)=>adaptiveSignal({distance,status:distance===null?"Unknown":"No flag"},prior);
const a=step(3.25);
assert.equal(a.route,null);
assert.equal(step(3.25,a).route,"Accumulated");
assert.equal(step(-3.5).route,"Immediate");
assert.equal(step(-3.25,a).evidence,1.75);
for(const gap of [1.5,null,0])assert.deepEqual(step(3.25,step(gap,a)),a);
assert.throws(()=>periodStudy(opts,4,2,NaN),RangeError);
const d=periodStudy(opts);
assert.equal(d.timing[1].noise.adaptive.delay,0);
assert.equal(d.timing[1].noise.confirmed.delay,1);
assert.equal(d.timing[2].noise.current.status,"No change");
assert.equal(periodStudy({...opts,late:true}).timing[1].growth.adaptive.status,"Incomplete");
assert.equal(periodStudy({...opts,actual:5}).timing[1].noise.adaptive.status,"No change");
assert.deepEqual(periodStudy(opts,1).rounds.slice(0,3),d.rounds.slice(0,3));
const artificial=[-5,0,4,-4,5,0].map((distance,i)=>({period:i+1,changedSites:i===2||i===3?1:0,
 current:[{noise:{distance,status:Math.abs(distance)>=3?"Flagged":"No flag"}}]}));
assert.deepEqual(detectionTiming(artificial,0,"noise","current",-2),
 {status:"Detected",delay:1,unavailable:0,outside:[1,5],opposite:[3]});
artificial[3].changedSites=0;
assert.equal(detectionTiming(artificial,0,"noise","current",-2).status,"Missed");
console.log("Adaptive cutoffs, reversals, missing evidence, direction and latency passed");
if(process.argv.includes("--repeat")){
 for(const duration of [0,1,4]){
   const totals={};
   for(let seed=40000;seed<40128;seed++){
     const {rounds,timing}=periodStudy({...opts,seed},duration);
     for(const method of ["current","rolling","confirmed","adaptive"]){
       const t=totals[method]??={any:0,delay:[0,0,0,0],growth:0,after:0};
       t.any+=Number(rounds.some(r=>r[method].some(s=>s.noise.status==="Flagged"||s.growth.status==="Flagged")));
       const score=timing[1].noise[method];
       if(score.delay!==null)t.delay[score.delay]++;
       t.growth+=Number(timing[1].growth[method].delay!==null);
       t.after+=Number(score.outside.some(p=>p>2+duration));
     }
   }
   console.log(duration,JSON.stringify(totals));
 }
}
