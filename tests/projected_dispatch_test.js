"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,repeatMixedReviews,reviewTradeoffs}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:521,assumed:5,actual:8,persistence:.7,late:false,siteCount:7,changedSites:3,trainingCount:128};
const seq=periodStudy(options);
const settings={signal:"noise",lag:1,first:1,sites:2,start:3,duration:4,extra:8,variation:5,slots:19,packs:14};
const costs={timelySlots:1,timelyPacks:3,delayedSlots:4,delayedPacks:1,first:false};
const controls={firstSites:2,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20},costs,projected:true};
const run=(fields={},changes={})=>mixedReviewStudy(seq,{...settings,...fields},.75,{...controls,...changes});
assert.throws(()=>run({},{projected:"yes"}),RangeError);
function audit(report){
 const {lag,slots,packs}=report.settings,c=report.controls.costs;
 const n=report.sites.length;
 const demand=[[1,1],[c.timelySlots,c.timelyPacks],[c.delayedSlots,c.delayedPacks]];
 const total=(jobs,j)=>jobs.reduce((s,k)=>s+demand[k][j],0);
 for(const [key,p] of Object.entries(report.policies)){
   const rounds=p.resources.rounds;
   for(const [t,r] of rounds.entries()){
     const source=rounds[t-lag];
     for(const [i,h] of r.hospitals.entries()){
       const lower=Math.floor(i*options.count/n),upper=Math.floor((i+1)*options.count/n);
       const period=report.periods[t];
       const jobs=period.selected[key].filter(x=>x>lower&&x<=upper).map(x=>period.lateCases.includes(x)?2:1);
       const ordinary=Array(report.baseline.rounds[t].hospitals[i].demand).fill(0);
       const arrival=c.first?jobs.concat(ordinary):ordinary.concat(jobs);
       assert.equal(h.arrivalSlots,total(arrival,0));
       assert.equal(h.arrivalPacks,total(arrival,1));
       assert.equal(h.waitingSlots,total(arrival.slice(h.onTime),0));
       assert.equal(h.waitingPacks,total(arrival.slice(h.onTime),1));
       const prior=source?.hospitals[i];
       if(!prior){
         assert.equal(h.projectedShortage,null);
         assert.equal(h.capacity,p.countDispatch.rounds[t].hospitals[i].capacity);
         assert.equal(h.fresh,p.countDispatch.rounds[t].hospitals[i].fresh);
       }else{
         assert.deepEqual(h.projectedShortage,{
           slots:Math.max(0,prior.arrivalSlots+(lag===1?prior.waitingSlots:0)-12-h.reserved),
           packs:Math.max(0,prior.arrivalPacks+(lag===1?prior.waitingPacks-prior.remaining:0)-12-h.reserved)
         });
       }
     }
     for(const [key,field,budget] of [["slots","capacity",slots],["packs","fresh",packs]]){
       const hs=r.hospitals;
       assert.equal(hs.reduce((s,h)=>s+h[field],0),12*n+budget);
       const need=hs.map(h=>h.projectedShortage?.[key]??0);
       const sum=need.reduce((s,x)=>s+x,0);
       const free=budget-hs.reduce((s,h)=>s+h.reserved,0);
       for(const [i,h] of hs.entries()){
         const actual=h[field]-12-h.reserved;
         if(sum<=free){assert(actual>=need[i]);continue;}
         const exact=need[i]*free/sum;
         assert(actual===Math.floor(exact)||actual===Math.ceil(exact));
         const fraction=j=>need[j]*free%sum;
         const ahead=need.filter((_,j)=>fraction(j)>fraction(i)||
           fraction(j)===fraction(i)&&(j-t+n)%n<(i-t+n)%n).length;
         const left=free-need.reduce((s,x)=>s+Math.floor(x*free/sum),0);
         assert.equal(actual,Math.floor(exact)+Number(ahead<left));
       }
     }
   }
 }
}
for(const lag of [1,2,3])for(const first of [false,true]){
 const fields={lag},c={costs:{...costs,first}};
 const projected=run(fields,c),base=run(fields,{...c,projected:false});
 assert.deepEqual(projected.periods,base.periods);
 for(const [key,p] of Object.entries(projected.policies))assert.deepEqual(p.countDispatch,base.policies[key].resources);
 audit(projected);
}
audit(run({slots:0,packs:0}));
audit(run({slots:500,packs:500}));
const large=run({lag:2,extra:80}),small=run({lag:2,extra:0,variation:0});
const bookings=m=>m.policies.ratio.resources.rounds.slice(0,4).map(r=>r.hospitals.map(h=>[h.capacity,h.fresh]));
assert.deepEqual(bookings(large),bookings(small));
function finish(g){let r;do{r=g.next();}while(!r.done);return r.value;}
const report=run(),repeat=finish(repeatMixedReviews(report)),grid=finish(reviewTradeoffs(report));
const cell=grid.cells.find(x=>x.weight===50&&x.minimum===20);
for(const [i,r] of repeat.rows.entries()){
 for(const key of ["missed","onTime","pending"]){
   assert.equal(cell.rows[i][key],r.policies.protected[key]);
   assert.equal(grid.cohorts[i][key],r.policies.ratio[key]);
 }
}
console.log("Projected slot and pack demands, proportional rounding, stale stock, matched selections and grid parity passed");
