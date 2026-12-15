"use strict";
const assert=require("node:assert/strict");
const {visitSchedule,visitTrace}=require("../src/visit_access");
const {recoveryPlan,recoveryStudy}=require("../src/visit_recovery");
const {jointBatch,jointCohortData}=require("../src/joint_cohort");
const weeks=[22,26,30,34,38];
let cases=0;
for(const site of [1,2,3,4])for(const limit of [0,1,100,167,375,500]){
 const due=visitSchedule(73,Array(4).fill(limit),weeks);
 for(const reserve of [0,1,50,500])for(const slots of [[0,limit,limit,limit],[limit,0,0,limit],[0,0,0,0],[Math.floor(limit/2),limit,limit,0]]){
   const plan=recoveryPlan(73,site,limit,weeks,slots,reserve);
   assert.equal(Object.keys(plan.masks).length,500);
   let waiting=[];
   for(const [j,r] of plan.rows.entries()){
     const scheduled=id=>due[id-1].rotate[j];
     assert.equal(r.starting,waiting.length);
     assert.deepEqual(r.superseded.map(x=>x.id).sort(),waiting.filter(scheduled).sort());
     waiting=waiting.filter(id=>!scheduled(id));
     const expected=waiting.splice(0,slots[j]===limit?reserve:0);
     assert.deepEqual(r.recovered.map(x=>x.id),expected);
     assert.equal(r.missed.length,limit-slots[j]);
     assert.ok(r.missed.every(scheduled));
     waiting.push(...r.missed);
     assert.equal(r.waiting,waiting.length);
     const missed=new Set(r.missed),served=new Set(expected);
     for(const [key,mask] of Object.entries(plan.masks)){
       const id=Number(key);
       assert.equal((id-1)%4,site-1);
       assert.equal(mask[j],scheduled(id)?!missed.has(id):served.has(id));
     }
   }
   assert.deepEqual(plan.pending.map(x=>x.id),waiting);
   cases++;
 }
}
for(const reserve of [-1,501,1.5,NaN])assert.throws(()=>recoveryPlan(1,1,10,weeks,[0,10,10,10],reserve),RangeError);
assert.throws(()=>recoveryPlan(1,1,10,weeks,[0,10,10,11],3),RangeError);
const inputs={anchor:{week:18,sizes:[149,125,26]},now:18,step:4,persistence:.5,spread:3,noise:3,
 headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:-.8,...jointBatch(73,4)};
const report={weeks,counts:[100,10,50,50],calendar:[100,0,100,100].map(n=>[n,10,50,50])};
const g=recoveryStudy(inputs,report,1,50);
let r;
do{r=g.next();}while(!r.done);
const {selected,batches}=r.value;
for(const [i,b] of batches.entries()){
 assert.equal(b.seed,jointBatch(73,i+1).seed);
 assert.equal(b.noiseSeed,jointBatch(73,i+1).noiseSeed);
 assert.equal(b.changed,100);
}
const {model,reading}=jointCohortData(inputs);
const visits=weeks.map((week,j)=>model.paths.map(p=>({week,sizes:p[j].map(reading)})));
let difference=0;
for(const row of selected.plan.rows)for(const recovery of row.recovered){
 const {id}=recovery,sample={visits:visits.map(column=>column[id-1])};
 const a=visitTrace(inputs,sample,selected.baseline.masks[id]);
 const b=visitTrace(inputs,sample,selected.plan.masks[id]);
 assert.equal(recovery.due,26);
 assert.equal(recovery.delay,row.week-26);
 for(const [j,week] of weeks.entries())if(week<=row.week)assert.deepEqual(a[j].forecast,b[j].forecast);
 const truth=model.paths[id-1].at(-1)[0];
 difference+=(Math.abs(b.at(-1).forecast[0].mean-truth)-Math.abs(a.at(-1).forecast[0].mean-truth))/500;
}
const score=batches[3].metrics[0];
assert.ok(Math.abs(score.after-score.before-difference)<1e-10);
console.log(cases,"recovery schedules, matched seeds, delayed evidence and paired error reconstruction passed");

const {recoveryAccount}=require("../src/visit_recovery");
let compared=0;
// Enumerate feasible whole scan counts separately from the account calculation.
for(const staff of [0,2,10])for(const credits of [0,4,19])for(const price of [1,3,5])
for(const networkSlots of [0,3,10])for(const siteSlots of [0,2,20])
for(const shifts of [0,1,2])for(const slots of [0,3,12])for(const extra of [0,5,30]){
 const grant={credits:extra,shifts,slots};
 const resources={site:1,price,staff,credits,throughput:4,networkSlots,siteSlots,grant};
 const account=recoveryAccount(resources,1);
 const pool={...grant};
 for(const requested of [0,5,8,3]){
   let feasible=0;
   for(let n=1;n<=requested;n++){
     if(n>staff+4*pool.shifts||n*price>credits+pool.credits||
        n>networkSlots+pool.slots||n>siteSlots+pool.slots)continue;
     feasible=n;
   }
   const entry=account.book(requested);
   assert.equal(entry.served,feasible);
   assert.equal(entry.spent,feasible*price);
   assert.equal(entry.binding.length>0,feasible<requested);
   for(let n=1;n<=feasible;n++){
     if(n>staff&&(n-staff-1)%4===0)pool.shifts--;
     if(n>siteSlots||n>networkSlots)pool.slots--;
   }
   pool.credits-=Math.max(0,feasible*price-credits);
   assert.deepEqual(entry.remaining,pool);
   compared++;
 }
 assert.deepEqual(grant,{credits:extra,shifts,slots});
}
const restricted={site:1,price:3,staff:0,throughput:50,credits:0,siteSlots:0,networkSlots:10,
 grant:{credits:300,shifts:1,slots:100}};
const limited=recoveryPlan(73,1,100,weeks,[100,0,100,100],25,restricted);
assert.deepEqual(limited.rows.map(r=>r.recovered.length),[0,0,25,0]);
assert.deepEqual(limited.rows[3].budget.binding,["staff"]);
assert.deepEqual(limited.remaining,{credits:225,shifts:0,slots:75});
assert.throws(()=>recoveryAccount(restricted,2),RangeError);
for(const n of [-1,1.5,501,NaN])assert.throws(()=>recoveryAccount(restricted,1).book(n),RangeError);
for(const k of ["credits","slots","shifts"])
 assert.throws(()=>recoveryAccount({...restricted,grant:{...restricted.grant,[k]:-1}},1),RangeError);
console.log(compared,"resource decisions matched enumeration, limited shifts and invalid inputs passed");

const {sharedRecoveryPlan}=require("../src/visit_recovery");
const resources=(grant,credits=0,networkSlots=0)=>[1,2,3,4].map(site=>({
 site,grant:{...grant},credits,networkSlots,throughput:4,price:site===1?3:1,
 siteSlots:site===1?0:10,staff:site===2?0:5
}));
const all=[100,100,100,100],off=[0,0,0,0];
const schedule={weeks,counts:all,calendar:[off,all,off,all]};
const grant={slots:5,credits:30,shifts:1};
const funds=resources(grant,10,4);
const one=sharedRecoveryPlan(73,schedule,10,funds);
assert.deepEqual(sharedRecoveryPlan(73,schedule,10,funds),one);
assert.deepEqual(one.rows[1].budget.sites.map(a=>a.served),[2,3,2,2]);
assert.deepEqual(one.rows[3].budget.sites.map(a=>a.served),[0,0,2,2]);
assert.deepEqual(one.remaining,{slots:0,credits:27,shifts:0});
const conflict=structuredClone(funds);
conflict[2].grant.credits++;
assert.throws(()=>sharedRecoveryPlan(73,schedule,10,conflict),RangeError);
let checks=0;
for(const pricePool of [0,5,50,500])for(const slotPool of [0,3,22,100])
for(const shiftPool of [0,1,4])for(const normal of [0,3,10])for(const policy of ["rotate","oldest","cheapest"]){
 const initial={credits:pricePool,slots:slotPool,shifts:shiftPool};
 const f=resources(initial,normal,normal);
 const snapshot=structuredClone(f);
 const result=sharedRecoveryPlan(73,schedule,20,f,policy);
 assert.deepEqual(f,snapshot);
 const balance={...initial};
 for(const [j,row] of result.rows.entries()){
   let spent=0,normalUsed=0,recovered=0;
   for(const [i,a] of row.budget.sites.entries()){
     const n=row.sites[i].recovered.length;
     assert.equal(n,a.served);
     assert.ok(n<=a.requested&&n<=20);
     assert.equal(a.spent,n*f[i].price);
     spent+=a.spent;
     recovered+=n;
     normalUsed+=Math.min(n,f[i].siteSlots);
     balance.shifts-=Math.ceil(Math.max(0,n-f[i].staff)/f[i].throughput);
     assert.equal(a.binding.length>0,n<a.requested);
     for(const x of row.sites[i].recovered){
       assert.equal((x.id-1)%4,i);
       assert.equal(result.masks[x.id][j],true);
       assert.ok(x.due<row.week);
     }
   }
   balance.credits-=Math.max(0,spent-normal);
   balance.slots-=recovered-Math.min(normalUsed,normal);
   assert.deepEqual(row.budget.remaining,balance);
   assert.ok(Object.values(balance).every(n=>n>=0));
   assert.equal(row.starting+row.missed.length-row.superseded.length-recovered,row.waiting);
 }
 assert.deepEqual(result.remaining,balance);
 checks++;
}
for(const [i,f] of funds.entries()){
 const isolated={...schedule,calendar:[all.map((n,k)=>i===k?0:n),all,all,all]};
 const combined=sharedRecoveryPlan(73,isolated,10,funds);
 const local=recoveryPlan(73,i+1,100,weeks,[0,100,100,100],10,f);
 assert.deepEqual(combined.remaining,local.remaining);
 for(const [id,mask] of Object.entries(local.masks))assert.deepEqual(combined.masks[id],mask);
}
console.log(checks,"shared pool scenarios passed, including single-site parity, shift ownership and rotating order");

const {queueOutcomes}=require("../src/visit_recovery");
assert.equal(batches[0].outcomes.spent,null);
assert.throws(()=>sharedRecoveryPlan(73,schedule,10,funds,"bad"),RangeError);
const stagger={weeks,counts:all,calendar:[[0,100,100,100],[0,100,0,100],all,all]};
const scarce=resources({credits:9,shifts:4,slots:40});
const compare=policy=>sharedRecoveryPlan(73,stagger,20,scarce,policy);
const turns=compare("rotate"),oldest=compare("oldest"),cheap=compare("cheapest");
assert.deepEqual(turns.rows[2].budget.sites.map(a=>a.served),[2,0,3,0]);
assert.deepEqual(oldest.rows[2].budget.sites.map(a=>a.served),[3,0,0,0]);
assert.deepEqual(cheap.rows[2].budget.sites.map(a=>a.served),[0,0,9,0]);
assert.ok(oldest.rows[2].recovered.every(a=>a.due===22));
assert.equal(queueOutcomes(oldest,weeks).meanDelay,8);
assert.equal(queueOutcomes(cheap,weeks).meanDelay,4);
assert.equal(queueOutcomes(cheap,weeks).waitWeeks,100*16+200*12-9*8);
const replace=sharedRecoveryPlan(73,{weeks,counts:[500,0,0,0],calendar:[off,off,[500,0,0,0],off]},50,funds,"oldest");
const summary=queueOutcomes(replace,weeks);
assert.equal(summary.replaced,1000);
assert.equal(summary.replacedWeeks,4000);
assert.equal(summary.openWeeks,2000);
assert.equal(summary.waitWeeks,6000);
assert.equal(summary.meanDelay,null);
for(const policy of ["oldest","cheapest","rotate"]){
 const later=sharedRecoveryPlan(73,{...stagger,calendar:[...stagger.calendar.slice(0,3),off]},20,scarce,policy);
 assert.deepEqual(later.rows.slice(0,3),compare(policy).rows.slice(0,3));
}
console.log("Staggered demand, replacement and pending time, unpriced spending and future isolation passed");

// Exhaust all small allocations independently, consuming site staff and regular slots one scan at a time.
let floorCases=0;
const small=[4,3,1,0],smallReport={counts:small,weeks:[22,26,30],calendar:[off,small]};
for(const credits of [0,2,6,10,20])for(const shifts of [0,1,2])for(const slots of [0,1,2,5])
for(const normal of [0,3])for(const target of [0,2,5]){
 const f=resources({credits,shifts,slots},normal,normal);
 f[0].staff=1;
 f[1].throughput=2;
 const replay=sharedRecoveryPlan(73,smallReport,5,f,"floor",target);
 const budget=replay.rows[1].budget;
 const feasible=[];
 for(let a=0;a<=4;a++)for(let b=0;b<=3;b++)for(let c=0;c<=1;c++){
   const counts=[a,b,c,0];
   let money=credits+normal,work=shifts,regular=normal,extra=slots;
   for(const [i,n] of counts.entries()){
     let staff=f[i].staff,local=f[i].siteSlots;
     for(let k=0;k<n;k++){
       money-=f[i].price;
       if(!staff){work--;staff=f[i].throughput;}
       staff--;
       if(regular&&local){regular--;local--;}else extra--;
     }
   }
   if(money>=0&&work>=0&&extra>=0)feasible.push(counts);
 }
 const meets=(counts,n)=>counts.every((v,i)=>v>=Math.min(n,small[i]));
 const best=[4,3,2,1,0].find(n=>feasible.some(x=>meets(x,n)));
 const served=budget.sites.map(a=>a.served);
 assert.equal(budget.floor.maximum,best);
 assert.equal(budget.floor.feasible,feasible.some(x=>meets(x,target)));
 assert.ok(feasible.some(x=>x.every((v,i)=>v===served[i])));
 assert.ok(meets(served,Math.min(best,target)));
 assert.deepEqual(budget.floor.gaps,served.map((v,i)=>Math.max(0,Math.min(target,small[i])-v)));
 if(!budget.floor.feasible){
   const funded=f.map(r=>({...r,grant:Object.fromEntries(Object.entries(r.grant).map(([k,n])=>[k,n+budget.floor.shortage[k]]))}));
   const retry=sharedRecoveryPlan(73,smallReport,5,funded,"floor",target);
   assert.deepEqual(retry.rows[1].budget.floor.gaps,[0,0,0,0]);
 }
 floorCases++;
}
for(const n of [-1,1.5,501,NaN])assert.throws(()=>sharedRecoveryPlan(73,schedule,10,funds,"floor",n),RangeError);
assert.deepEqual(sharedRecoveryPlan(73,schedule,10,funds,"floor",0).rows,
 sharedRecoveryPlan(73,schedule,10,funds,"cheapest").rows);
console.log(floorCases,"minimum comparisons against all small allocations, funding retries and zero minimum parity passed");

const {reservationChanges}=require("../src/visit_recovery");
const nothing={week:34,credits:0,shifts:0,slots:0};
const grantForTiming={credits:30,shifts:3,slots:17};
const timedFunds=resources(grantForTiming,2,3);
const timed=(hold,report=schedule)=>sharedRecoveryPlan(73,report,10,timedFunds,"hold",4,hold);
const immediate=sharedRecoveryPlan(73,schedule,10,timedFunds,"floor",4);
let timings=0;
for(const week of [26,30,34])for(const credits of [0,1,15,30])for(const shifts of [0,1,3])for(const slots of [0,7,17]){
 const hold={week,credits,shifts,slots};
 const plan=timed(hold);
 const left={...grantForTiming};
 for(const row of plan.rows){
   const b=row.budget;
   assert.equal(b.released,row.week===week);
   for(const key of Object.keys(left)){
     const held=row.week<week?hold[key]:0;
     assert.equal(b.held[key],held);
     assert.equal(b.opening[key],left[key]-held);
     for(const site of b.sites)left[key]-=site.used[key];
     assert.equal(b.remaining[key],left[key]-held);
     assert.ok(b.remaining[key]>=0);
     assert.equal(b.totalLeft[key],left[key]);
   }
 }
 assert.deepEqual(plan.remaining,left);
 if(week===26||!(credits+shifts+slots))assert.deepEqual(plan.masks,immediate.masks);
 const delta=reservationChanges(immediate,plan).counts;
 const both=delta.unchanged+delta.earlier+delta.delayed;
 assert.equal(both+delta.gained,queueOutcomes(plan,weeks).recovered);
 assert.equal(both+delta.lost,queueOutcomes(immediate,weeks).recovered);
 timings++;
}
for(const bad of [null,{...nothing,week:38},{...nothing,week:22},{...nothing,credits:-1},
 {...nothing,slots:18},{...nothing,shifts:4},{...nothing,credits:0.5}])
 assert.throws(()=>timed(bad),RangeError);
const future={...schedule,calendar:[off,all,off,off]};
const locked={week:34,...grantForTiming};
assert.deepEqual(timed(locked,future).rows.slice(0,3),timed(locked).rows.slice(0,3));
const laterDemand={weeks,counts:all,calendar:[[0,100,100,100],[100,100,0,100],all,all]};
const tiny=resources({credits:3,slots:3,shifts:0});
const nowPlan=sharedRecoveryPlan(73,laterDemand,10,tiny,"floor",0);
const savePlan=sharedRecoveryPlan(73,laterDemand,10,tiny,"hold",0,{...nothing,week:30,credits:3});
assert.deepEqual(reservationChanges(nowPlan,savePlan).counts,{gained:3,lost:1,earlier:0,delayed:0,unchanged:0});
const pairA={rows:[{week:26,recovered:[{id:1,due:22}]},{week:34,recovered:[{id:1,due:30}]}]};
const pairB={rows:[{week:30,recovered:[{id:1,due:22}]}]};
assert.deepEqual(reservationChanges(pairA,pairB).counts,{gained:0,lost:1,earlier:0,delayed:1,unchanged:0});
console.log(timings,"reservation schedules, balances, later demand, repeated path matching and release boundaries passed");

let decisions=0;
for(const week of [26,30,34])for(const credits of [0,1,15,30])for(const shifts of [0,1,3])for(const slots of [0,7,17]){
 const hold={week,credits,shifts,slots};
 const adaptive=report=>sharedRecoveryPlan(73,report,10,timedFunds,"adaptive",4,hold);
 const replay=adaptive(schedule);
 assert.deepEqual(replay.rows.slice(0,3),adaptive(future).rows.slice(0,3));
 const left={...grantForTiming},held={credits,shifts,slots};
 for(const row of replay.rows){
   const b=row.budget,d=b.decision;
   const targets=b.sites.map(a=>Math.min(a.requested,d.target));
   let money=0,work=0,regular=3,extra=0;
   for(const [i,n] of targets.entries()){
     const f=timedFunds[i];
     let staff=f.staff,local=f.siteSlots;
     for(let j=0;j<n;j++){
       money+=f.price;
       if(!staff){staff=f.throughput;work++;}
       staff--;
       if(regular&&local){regular--;local--;}else extra++;
     }
   }
   const needed={credits:Math.max(0,money-2),shifts:work,slots:extra};
   for(const k of Object.keys(held)){
     const expected=row.week===week?held[k]:Math.max(0,needed[k]-(left[k]-held[k]));
     assert.equal(d.amount[k],expected);
     held[k]-=d.amount[k];
     assert.equal(b.held[k],held[k]);
     assert.equal(b.opening[k]+held[k],left[k]);
     for(const site of b.sites)left[k]-=site.used[k];
     assert.equal(b.totalLeft[k],left[k]);
     assert.ok(b.remaining[k]>=0&&held[k]>=0);
   }
   assert.ok(b.sites.every((s,i)=>s.served>=targets[i]));
   decisions++;
 }
 assert.deepEqual(held,{credits:0,slots:0,shifts:0});
 assert.deepEqual(left,replay.remaining);
}
const three={...nothing,week:30,credits:3};
const responsive=sharedRecoveryPlan(73,laterDemand,10,tiny,"adaptive",1,three);
const scheduled=sharedRecoveryPlan(73,laterDemand,10,tiny,"hold",1,three);
assert.equal(queueOutcomes(responsive,weeks).recovered,1);
assert.equal(queueOutcomes(scheduled,weeks).recovered,3);
assert.ok(queueOutcomes(responsive,weeks).waitWeeks>queueOutcomes(scheduled,weeks).waitWeeks);
assert.deepEqual(sharedRecoveryPlan(73,laterDemand,10,tiny,"adaptive",0,three).masks,savePlan.masks);
console.log(decisions,"adaptive decisions, minimum release quantities, conservation, future isolation and harmful release example passed");
