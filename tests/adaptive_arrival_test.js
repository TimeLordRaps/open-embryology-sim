"use strict";
const assert=require("node:assert/strict");
const {periodStudy}=require("../src/periods");
const {mixedReviewStudy,calibrateArrivals}=require("../src/resource_study");
const options={metric:"Head Circumference",seed:42,count:265,assumed:5,actual:8,persistence:.7,late:false,siteCount:5,changedSites:3,trainingCount:128};
const settings={signal:"noise",lag:1,first:1,sites:2,start:3,duration:4,extra:8,variation:5,slots:19,packs:14,demandSeed:4294967260};
const controls={firstSites:2,firstRate:80,otherRate:20,seed:42,local:false,blend:{weight:50,minimum:20},
 costs:{timelySlots:1,timelyPacks:3,delayedSlots:4,delayedPacks:1,first:false},projected:true,percentile:80};

function evaluate(lag,feedbackWindow){
 const input={...settings,lag};
 const report=mixedReviewStudy(periodStudy(options),input,.75,controls);
 const g=calibrateArrivals(report,{first:5,extra:31,feedbackWindow});
 let step;
 do{step=g.next()}while(!step.done);
 return step.value;
}
for(const size of [-1,4,1.5,"2"])assert.throws(()=>evaluate(1,size),RangeError);
for(const [lag,size] of [[1,1],[1,2],[1,3],[2,2]]){
 const result=evaluate(lag,size);
 let changed=0;
 for(const scenario of ["original","shifted"]){
   const input={...settings,lag,...(scenario==="shifted"?{first:5,extra:31}:{})};
   const counters={};
   for(const test of result.tests){
     const run=mixedReviewStudy(periodStudy({...options,seed:test.cohortSeed}),{...input,demandSeed:test.demandSeed},
       .75,{...controls,seed:test.delaySeed},null,result.corrections,result.bySite,size);
     for(const [rule,{siteAdjusted,adaptive}] of Object.entries(run.policies)){
       assert.equal(test[scenario][rule].adaptive.missed,adaptive.totals.missed);
       if(lag===2)assert.deepEqual(adaptive.totals,siteAdjusted.totals);
       for(const [t,r] of adaptive.rounds.entries())for(const [i,h] of r.hospitals.entries()){
         const frozen=siteAdjusted.rounds[t].hospitals[i];
         if(!frozen.forecast){assert.equal(h.forecast,null);continue;}
         for(const [key,field] of [["slots","arrivalSlots"],["packs","arrivalPacks"]]){
           const rows=siteAdjusted.rounds.filter(x=>x.period<=r.period-lag).map(x=>x.hospitals[i])
             .filter(x=>x.forecast).slice(-size);
           const errors=rows.map(x=>{
             const y=x[field],{low,high}=x.forecast[key];
             return y<low?y-low:y>high?y-high:0;
           });
           const mean=errors.reduce((a,b)=>a+b,0)/(errors.length+1);
           const shift=mean<0?-Math.floor(.5-mean):Math.floor(.5+mean);
           const f=h.forecast[key],base=frozen.forecast[key];
           assert.deepEqual(f.feedback.errors,errors.reverse());
           assert.equal(f.feedback.sourcePeriod,r.period-lag);
           assert.equal(f.feedback.shift,shift||0);
           assert.equal(h[field],frozen[field]);
           for(const name of ["low","median","high","plan"])assert.equal(f[name],Math.max(12,base[name]+shift));
           const c=counters[[rule,i,key]]??={available:0,shifted:0,score:0,n:0};
           c.available+=Number(rows.length>0);
           c.shifted+=Number(shift!==0);
           changed+=Number(shift!==0);
           c.score+=f.high-f.low+10*Math.max(0,f.low-h[field],h[field]-f.high);
           c.n++;
         }
       }
     }
   }
   for(const [rule,group] of Object.entries(result.comparisons[scenario])){
     for(const key of ["slots","packs"]){
       const sites=group.adaptive.slice(1);
       for(const [i,site] of sites.entries()){
         const c=counters[[rule,i,key]];
         assert.equal(site[key].available,c.available);
         assert.equal(site[key].shifted,c.shifted);
         assert.equal(site[key].intervalScore,c.score/c.n);
       }
       for(const metric of ["available","shifted"])
         assert.equal(group.adaptive[0][key][metric],sites.reduce((sum,h)=>sum+h[key][metric],0));
     }
   }
 }
 assert.equal(changed>0,lag===1);
}
console.log("Released-only feedback, three windows, independent frozen history, score totals and late-report parity passed");
