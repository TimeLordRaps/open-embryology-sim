"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,repeatMixedReviews,reviewTradeoffs}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:521,assumed:5,actual:8,persistence:.7,late:false,siteCount:7,changedSites:3,trainingCount:128};
const seq=periodStudy(options);
const settings={signal:"noise",lag:1,first:1,sites:2,start:3,duration:4,extra:8,variation:5,slots:19,packs:14};
const costs={timelySlots:1,timelyPacks:3,delayedSlots:4,delayedPacks:1,first:false};
const controls={firstSites:2,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20},costs,projected:true,percentile:80};
const run=(s={},c={})=>mixedReviewStudy(seq,{...settings,...s},.75,{...controls,...c});
for(const percentile of [9,91,NaN,80.1])assert.throws(()=>run({},{percentile}),RangeError);
assert.throws(()=>run({},{projected:false}),RangeError);
for(const lag of [1,2,3]){
 const last=run({lag},{percentile:null});
 for(const percentile of [10,50,80,90]){
   const m=run({lag},{percentile});
   assert.deepEqual(m.periods,last.periods);
   for(const [name,p] of Object.entries(m.policies)){
     assert.deepEqual(p.lastDispatch,last.policies[name].resources);
     const rounds=p.resources.rounds;
     for(const [key,field] of [["slots","arrivalSlots"],["packs","arrivalPacks"]]){
       let count=0,inside=0,loss=0,lastLoss=0,width=0;
       const penalty=d=>Math.max(d*percentile,-d*(100-percentile))/100;
       for(const [i,r] of rounds.entries())for(const [j,h] of r.hospitals.entries()){
         if(i<2*lag){assert.equal(h.forecast,null);continue;}
         const source=i-lag;
         const prior=rounds[source].hospitals[j];
         const values=[];
         for(let t=0;t+lag<=source;t++)for(let k=0;k<options.siteCount;k++){
           const delta=rounds[t+lag].hospitals[k][field]-rounds[t].hospitals[k][field];
           values.push(Math.max(12,prior[field]+delta));
         }
         const pick=q=>values.find(v=>100*values.filter(x=>x<=v).length>=q*values.length&&100*values.filter(x=>x<v).length<q*values.length);
         const f=h.forecast[key];
         assert.equal(h.forecast.samples,values.length);
         assert.deepEqual(f,{last:prior[field],low:pick(10),median:pick(50),high:pick(90),plan:pick(percentile)});
         const adjustment=lag!==1?0:key==="slots"?prior.waitingSlots:prior.waitingPacks-prior.remaining;
         assert.equal(h.projectedShortage[key],Math.max(0,f.plan+adjustment-12-h.reserved));
         count++;
         inside+=Number(f.low<=h[field]&&h[field]<=f.high);
         width+=f.high-f.low;
         loss+=penalty(h[field]-f.plan);lastLoss+=penalty(h[field]-f.last);
       }
       const score=p.forecastScore[key];
       assert.equal(count,options.siteCount*(6-2*lag));
       assert.equal(score.count,count);assert.equal(score.inside,inside);
       assert.equal(score.below+score.inside+score.above,count);
       if(count){
         assert.equal(score.width,width/count);
         assert(Math.abs(score.loss-loss/count)<1e-10);
         assert(Math.abs(score.lastLoss-lastLoss/count)<1e-10);
       }else{
         assert.equal(score.loss,null);assert.equal(score.width,null);
         assert.deepEqual(p.resources.totals,p.lastDispatch.totals);
       }
     }
   }
 }
}
const plans=x=>x.policies.ratio.resources.rounds.slice(0,5).map(r=>r.hospitals.map(h=>[h.forecast,h.capacity,h.fresh]));
assert.deepEqual(plans(run({start:5,duration:2,extra:80})),plans(run({start:5,duration:2,extra:5})));
function finish(g){let r;do{r=g.next();}while(!r.done);return r.value;}
const m=run(),rep=finish(repeatMixedReviews(m)),map=finish(reviewTradeoffs(m));
const cell=map.cells.find(x=>x.weight===50&&x.minimum===20);
for(const [i,r] of rep.rows.entries()){
 const p=r.policies.protected;
 for(const key of ["missed","pending","onTime"])assert.equal(p[key],cell.rows[i][key]);
 assert.equal(p.forecastScore.slots.count,28);
}
console.log("Released changes, upper and lower ranks, forecast loss, queue adjustment, empty history and grid replay passed");
