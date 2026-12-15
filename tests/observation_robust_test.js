"use strict";
const assert=require("node:assert/strict");
const {rankBudget,costFrontier,timedPlan}=require("../src/observation_budget");
const {robustPlans}=require("../src/observation_robust");
const {failureWeights}=require("../src/observation_probability");
const groups=require("../fixtures/observation_budget.json");
const cases=require("../fixtures/observation_backup.json");
const {interleaveSites}=require("../src/observation_outage");
const {clusterRequests}=require("../src/observation_demand");
const base=interleaveSites(require("../src/observation_replay").study());
const settings={processor:.1,link:.2,shared:.5,copy:.5,increase:.1,premium:25,limit:2};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
for(const site of [19,20,21,22])assert.equal(cases.filter(c=>c.site===site).length,12);
for(const g of groups)for(const lag of [0,6,18]){
 const layer=g.demand[lag];
 for(const [key,record] of Object.entries(g.scores[lag]))
   assert.equal(layer[key].reduce((a,b)=>a+b),record[0]);
 const ranked=rankBudget(g.scores[lag],failureWeights(.1,.2,.5),.5,4);
 const designs=costFrontier(ranked,[2,2,1,1],6);
 const plans=robustPlans(layer,designs,settings);
 assert.equal(plans.length,16);
 for(const p of plans){
   assert.equal(p.scenarios.length,16);
   close(p.nominal,p.scenarios.slice(0,4).reduce((s,x)=>s+x.success,0)/4);
   close(p.worst.success,Math.min(...p.scenarios.map(x=>x.success)));
   assert.equal(p.fits,p.highCost<=2);
 }
 for(const pr of [.1,.2])for(const lr of [.2,.2+.1]){
   const alt=rankBudget(g.scores[lag],failureWeights(pr,lr,.5),.5,4);
   for(const p of plans){
     const subset=p.scenarios.filter(s=>s.p===pr&&s.l===lr);
     close(subset.reduce((n,x)=>n+x.success,0)/4,alt.find(x=>x.mask===p.mask).success);
   }
 }
}
const group=groups.find(x=>x.delay===12&&!x.expanded&&x.sharing);
for(const [first,repair] of [[0,0],[15,12],[7,3],[12,4]]){
 const counts=[0,0,0,0];
 for(const c of cases){
   const rows=clusterRequests(base,c.site,c.start);
   const p=timedPlan(rows,c,group,first,repair,6);
   if(p.arrivals.every((t,i)=>t<=i+25))counts[c.site-19]++;
 }
 assert.deepEqual(counts,group.demand[6][first*16+repair]);
}
const equal=robustPlans(group.demand[6],[{mask:1,cost:4,success:0}],{...settings,processor:1,link:1,limit:5});
assert.ok(equal[0].fits);
assert.equal(equal[0].scenarios.length,4);
assert.throws(()=>robustPlans(group.demand[6],[],{...settings,increase:NaN}));
console.log("84 timing groups, four demand strata, 192 direct replays and budget boundaries passed");
const artificial=Array.from({length:256},(_,key)=>{
 const a=(key>>4)&3,repair=key&3;
 return Array(4).fill(a===3?(repair===0||repair===3?12:0):a===0?0:9);
});
const fixture=(layer,mode,options={})=>robustPlans(layer,[{mask:3,cost:1,success:0}],
 {...settings,processor:.5,link:0,increase:0,shared:.2,copy:.3,mode,...options})[0].worst;
// For t=(1+shared)/4 the independent-set score is 2t² + .75(1-2t).
const vertex=fixture(artificial,"full");
close(vertex.shared,.5);close(vertex.copy,0);close(vertex.success,.46875);
for(let i=0;i<=100;i++)for(const copy of [0,.3,1])
 assert.ok(fixture(artificial,"corners",{shared:i/100,copy}).success>=vertex.success-1e-12);
const agreement=artificial.map((_,key)=>Array(4).fill([0,3].includes((key>>4)&3)?12:0));
const span={processor:.4,increase:.2,shared:0};
close(fixture(agreement,"corners",span).success,.52);
close(fixture(agreement,"grid",span).success,.5);
assert.throws(()=>fixture(agreement,"bogus"));
let misses=0,lower=0,changed=0,strict=0,cheaper=0,total=0;
for(const g of groups)for(const lag of [0,6,18]){
 const designs=costFrontier(rankBudget(g.scores[lag],failureWeights(.1,.2,.5),.5,2),[2,2,1,1],2);
 const [corners,grid,full]=["corners","grid","full"].map(mode=>robustPlans(g.demand[lag],designs,{...settings,mode}));
 if(grid[0].mask!==full[0].mask){
   changed++;
   const old=full.find(y=>y.mask===grid[0].mask);
   if(full[0].worst.success>old.worst.success+1e-12)strict++;
   else if(full[0].highCost<old.highCost)cheaper++;
 }
 for(const x of grid){
   const c=corners.find(y=>y.mask===x.mask),f=full.find(y=>y.mask===x.mask);
   assert.equal(x.scenarios.length,100);
   assert.ok(f.worst.success<=x.worst.success+1e-12&&x.worst.success<=c.worst.success+1e-12);
   total++;
   if(c.worst.success>x.worst.success+1e-12)misses++;
   if(x.worst.success>f.worst.success+1e-12)lower++;
 }
 if(g===group&&lag===6)console.log(full[0].mask,full[0].worst);
}
console.log({total,misses,lower,changed,strict,cheaper});
