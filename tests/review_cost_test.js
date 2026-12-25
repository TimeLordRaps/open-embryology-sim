"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,rankReviews,repeatMixedReviews}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:2048,assumed:5,actual:8,persistence:.7,late:false};
const settings={signal:"noise",lag:1,first:1,sites:1,start:3,duration:4,extra:8,variation:0,slots:8,packs:8};
const controls={firstSites:1,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20}};
const seq=periodStudy(options);
const run=(changes={},s=seq)=>mixedReviewStudy(s,settings,1,{...controls,...changes});
const original=run();
const unit={timelySlots:1,timelyPacks:1,delayedSlots:1,delayedPacks:1,first:false};
const costs={...unit,delayedSlots:2};
assert.deepEqual(run({costs:unit}).policies,original.policies);
assert.deepEqual(run({costs:{...unit,first:true}}).policies,original.policies);
for(const invalid of [{first:0},{delayedPacks:7},{timelySlots:0},{delayedSlots:1.2},{timelyPacks:NaN}])
 assert.throws(()=>run({costs:{...unit,...invalid}}),RangeError);
function audit(report,normal){
 const c=report.controls.costs,types=["ordinary","timely","delayed"];
 assert.deepEqual(report.periods,normal.periods);
 for(const [key,p] of Object.entries(report.policies)){
   assert.deepEqual(p.unitTotals,normal.policies[key].resources.totals);
   const {rounds,classes,totals}=p.resources;
   const independent=types.map(()=>({demand:0,onTime:0,late:0,missed:0,pending:0}));
   const slot=[1,c.timelySlots,c.delayedSlots],pack=[1,c.timelyPacks,c.delayedPacks];
   for(const [i,hospital] of report.sites.entries()){
     let queue=[],stock=0;
     for(const [k,r] of rounds.entries()){
       const h=r.hospitals[i],block=report.periods[k];
       const lo=Math.floor(i*report.options.count/report.sites.length);
       const hi=Math.floor((i+1)*report.options.count/report.sites.length);
       const reviews=block.selected[key].filter(id=>id>lo&&id<=hi).map(id=>block.lateCases.includes(id)?2:1);
       const ordinary=Array(report.baseline.rounds[k].hospitals[i].demand).fill(0);
       const current=c.first?[...reviews,...ordinary]:[...ordinary,...reviews];
       assert.equal(h.demand,current.length);
       assert.equal(h.due,queue.length);
       assert.equal(h.carry,stock);
       const all=[...queue,...current];
       let used=0,consumed=0;
       const starts=h.onTime+h.late;
       assert.equal(h.late,Math.min(queue.length,starts));
       for(const [j,x] of all.entries()){
         const old=j<queue.length,served=j<starts;
         if(!old)independent[x].demand++;
         if(served){
           independent[x][old?"late":"onTime"]++;
           used+=slot[x];consumed+=pack[x];
         }else if(old)independent[x].missed++;
         else if(k===5)independent[x].pending++;
       }
       assert(used<=h.capacity&&consumed<=stock+h.fresh);
       if(starts<all.length){
         const next=all[starts];
         assert(used+slot[next]>h.capacity||consumed+pack[next]>stock+h.fresh);
       }
       assert.equal(h.usedSlots,used);assert.equal(h.usedPacks,consumed);
       assert.equal(h.unusedSlots,h.capacity-used);
       assert.equal(h.expired,Math.max(0,stock-consumed));
       stock=h.fresh+stock-consumed-h.expired;
       assert.equal(h.remaining,stock);
       queue=current.slice(h.onTime);
       assert.equal(h.waiting,queue.length);
     }
   }
   types.forEach((x,i)=>assert.deepEqual(classes[x],independent[i]));
   const used=units=>independent.reduce((s,x,i)=>s+units[i]*(x.onTime+x.late),0);
   assert.equal(totals.usedSlots,used(slot));assert.equal(totals.usedPacks,used(pack));
   assert.equal(totals.usedPacks+totals.expired+totals.remaining,6*(12*report.sites.length+settings.packs));
 }
}
for(const first of [false,true]){
 const m=run({costs:{...costs,first}});
 audit(m,original);
 assert.equal(m.policies.ratio.resources.totals.missed,first?204:173);
 assert.equal(m.policies.ratio.resources.classes.ordinary.missed,first?201:0);
}
const small=periodStudy({...options,count:257,siteCount:5,changedSites:3,trainingCount:128});
const custom={...unit,delayedSlots:3,delayedPacks:2,timelyPacks:6,first:true};
const sample=run({costs:custom,local:true},small);
audit(sample,run({local:true},small));
function finish(it){let r;do{r=it.next();}while(!r.done);return r.value;}
const grid=finish(require("../src/resource_study").reviewTradeoffs(sample));
const repeat=finish(repeatMixedReviews(sample));
const cell=grid.cells.find(x=>x.minimum===20&&x.weight===50);
for(const [i,r] of repeat.rows.entries()){
 for(const key of ["missed","pending","onTime"])assert.equal(cell.rows[i][key],r.policies.protected[key]);
}
assert(grid.cells.some(x=>x.initial.missed!==0));
console.log("Independent queue prefix, two-resource accounting, order effects, mixed costs and grid parity passed");
