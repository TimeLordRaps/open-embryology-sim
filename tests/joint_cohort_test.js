"use strict";
const assert=require("node:assert/strict");
const {pregnancyTrace,jointCohort,allocationImpact,capacityStudy,teamRecovery,constrainedRecovery,jointBatch}=require("../src/joint_cohort");
const base={anchor:{week:18,sizes:[149,125,26]},now:18,seed:73,noiseSeed:39713,step:4,persistence:.5,
 spread:3,noise:3,headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:3,actualPersistence:.5};
const run=overrides=>jointCohort({...base,...overrides});
for(const invalid of [{actualNoise:0},{noiseSeed:1.5},{seed:-1},{actualPersistence:1.1},{noise:NaN},
 {anchor:null},{now:17},{now:35},{step:7}])assert.throws(()=>run(invalid),RangeError);
const match=run();
const trace=pregnancyTrace(match,1251,0);
assert.throws(()=>pregnancyTrace(match,1251,0,38),RangeError);
const revised=pregnancyTrace(match,1251,0,26);
const altered=structuredClone(match);
altered.selection.horizons[1].recoveryData.evaluation[0].reading[0]+=10;
assert.deepEqual(pregnancyTrace(altered,1251,0,26).points.map(p=>p.mean),revised.points.map(p=>p.mean));
assert.notEqual(pregnancyTrace(altered,1251,0,30).points[0].mean,pregnancyTrace(match,1251,0,30).points[0].mean);
assert.deepEqual(revised.points.map(p=>p.frozen),trace.points.slice(1).map(p=>p.mean));
assert.equal(trace.issued,22);
assert.deepEqual(trace.points.map(p=>p.week),[26,30,34,38]);
assert.throws(()=>pregnancyTrace(match,1250,0),RangeError);
assert.throws(()=>pregnancyTrace(match,1251,3),RangeError);
const alternateTrace=pregnancyTrace(run({testCorrelation:1}),1251,0);
assert.deepEqual(trace.points.map(({reading,...r})=>r),alternateTrace.points.map(({reading,...r})=>r));
assert.notEqual(trace.points[0].reading,alternateTrace.points[0].reading);

assert.equal(allocationImpact(match,26,0,1),null);
assert.throws(()=>allocationImpact(match,26,7,4,5),RangeError);
assert.throws(()=>allocationImpact(match,27,7,4),RangeError);
const stopped=run({networkOutage:100,rateDrop:50,affectedTeams:4});
for(const h of stopped.selection.horizons){
 const impact=allocationImpact(stopped,h.week,7,4,15);
 for(const p of impact.plans){
   assert.equal(p.met,0);
   assert.equal(p.meanRecovered,0);
   assert.equal(p.probability,0);
   assert.deepEqual(p.metrics.map(a=>a.change),h.systematic.metrics.map(a=>a.change));
 }
}
const equalOrder=allocationImpact(run({recoveryPercent:60,sharedPercent:50}),26,13,5);
for(const plan of equalOrder.plans){
 assert.deepEqual(plan.queue,plan.ranked.queue);
 assert.equal(plan.different,0);
 assert(plan.paired.every(a=>a.change===0&&a.standardError===0));
}
for(const h of match.selection.horizons){
 const replay=allocationImpact(match,h.week,25,25);
 for(const plan of replay.plans){
   assert(plan.sensitivity.every(a=>a.tied===750));
   assert.equal(plan.individual[749].path,2000);
 }
}
const allReturned=allocationImpact(match,26,25,25);
for(const p of allReturned.plans){
 assert.equal(p.met,256);
 assert.equal(p.meanRecovered,25);
 assert(p.metrics.every(a=>a.change===0));
}
for(const rates of [null,[],[1,2,3,101],[1,-1,2,0],[3,4,1.5,0],Array(4)])
 assert.throws(()=>capacityStudy([3,8,0,5],60,50,1,10,rates),RangeError);
const varied=capacityStudy([3,8,0,5],60,50,1,10,[95,10,50,90]);
assert.deepEqual(varied[13].targets[5].loads,[3,3,0,5]);
for(const row of varied)assert.deepEqual(row.targets,row.robust);
for(const drop of [null,-1,101,1.5,"5"])assert.throws(()=>capacityStudy([3,8,0,5],60,50,1,10,[95,10,50,90],drop),RangeError);
const stressPlan=capacityStudy([3,8,0,5],60,50,1,10,[95,10,50,90],50)[7];
assert.deepEqual(stressPlan.robust[4].loads,[3,0,0,3]);
assert(stressPlan.robust[4].worst>stressPlan.targets[4].worst);
assert(stressPlan.robust[4].probability<stressPlan.targets[4].probability);
for(const n of [0,5,1.2,null,"2"])assert.throws(()=>capacityStudy([2,2,2,2],60,0,0,0,undefined,30,n),RangeError);
let previous=Infinity;
for(const n of [1,2,3,4]){
 const study=capacityStudy([1,1,1,1],80,50,0,0,undefined,30,n)[4];
 assert.equal(study.groups.length,[0,4,10,14,15][n]);
 const result=study.robust[4];
 assert(result.worst<=previous);
 previous=result.worst;
 study.groups.forEach((group,k)=>assert(Math.abs(result.byGroup[k]-.5**group.length*.8**(4-group.length))<1e-12));
 assert(Math.abs(result.worst-.5**n*.8**(4-n))<1e-12);
}
const pairLoss=capacityStudy([3,8,0,5],60,50,1,10,[95,10,50,90],50,2)[7];
assert.deepEqual(pairLoss.robust[4].loads,[2,0,0,4]);
assert(Math.abs(pairLoss.robust[4].worst-.281916)<1e-12);
assert.equal(capacityStudy([25,0,0,0],60,50,0,0,undefined,100)[10].robust[1].worst,0);
assert.deepEqual(varied[3].targets[3].loads,[3,0,0,0]);
assert.deepEqual(capacityStudy([8,5,3,0],60,50,1,10,[10,90,95,50])[13].targets[5].loads,[3,5,3,0]);
assert.deepEqual(capacityStudy([3,8,0,5],60,50,1,10,[60,60,60,60]),capacityStudy([3,8,0,5],60,50,1,10));

for(const limits of [null,[],[1,2,3,26],[1,-1,2,0],[3,4,1.5,0],Array(4)])
 assert.throws(()=>capacityStudy(limits,60,50,1,10),RangeError);
assert.equal(capacityStudy([0,0,0,0],60,50,1,10)[25].targets[1],null);
assert.equal(capacityStudy([1,0,0,2],60,50,0,100)[25].targets[2].probability,0);
const limited=capacityStudy([3,8,0,5],60,50,1,10);
assert.deepEqual(limited[13].targets[5].loads,[0,7,0,5]);
assert.equal(limited[25].targets[16].unused,7);
assert.equal(limited[25].targets[17],null);

for(const args of [[-1,2,60,50,1,10],[1,2,60,50,-1,10],[1,2,60,50,1,101],[1,2,60,50,.5,10]])
 assert.throws(()=>constrainedRecovery(...args),RangeError);
for(const n of [0,1,13,25])for(const teams of [1,2,3,4])for(const cost of [0,1,5,25])for(const outage of [0,10,100]){
 const plan=constrainedRecovery(n,teams,60,50,cost,outage);
 if(cost*(teams-1)>n){
   assert.equal(plan.available,null);
   assert.equal(plan.probabilities,null);
   continue;
 }
 assert.equal(plan.loads.reduce((s,x)=>s+x,plan.cost),n);
 assert.ok(Math.abs(plan.probabilities.reduce((s,x)=>s+x,0)-1)<1e-12);
 assert.ok(Math.abs(plan.probabilities.reduce((s,x,i)=>s+i*x,0)-plan.expected)<1e-12);
 assert.ok(plan.probabilities[0]>=outage/100);
 if(outage===100||!plan.available)assert.equal(plan.probabilities[0],1);
 if(!cost&&!outage)assert.deepEqual(plan.probabilities,teamRecovery(n,teams,60,50).probabilities);
}


for(const args of [[26,1,60,50],[1,0,60,50],[1,2,101,0],[1,2,60,-1],[1.5,2,60,50]])
 assert.throws(()=>teamRecovery(...args),RangeError);
for(const n of [0,1,2,5,13,25])for(const p of [0,20,60,100])for(const shared of [0,50,100]){
 for(const teams of [1,2,3,4,25]){
   const r=teamRecovery(n,teams,p,shared);
   assert.equal(r.loads.reduce((s,v)=>s+v),n);
   assert(Math.max(...r.loads)-Math.min(...r.loads)<=1);
   assert.equal(r.probabilities.length,n+1);
   assert(Math.abs(r.atLeast[0]-1)<1e-12);
   assert(Math.abs(r.probabilities.reduce((s,v,i)=>s+i*v,0)-n*p/100)<1e-12);
   if(teams===1)assert(Math.abs(r.probabilities[0]-(n?shared/100*(1-p/100)+(1-shared/100)*(1-p/100)**n:1))<1e-12);
   if(teams>=n||shared===0)assert(Math.abs(r.probabilities[0]-(1-p/100)**n)<1e-12);
 }
}

for(const recoveryPercent of [-1,101,2.5,null,"50"])assert.throws(()=>run({recoveryPercent}),RangeError);
const none=run({recoveryPercent:0}),partialRecovery=run({recoveryPercent:60});
assert.deepEqual(partialRecovery.horizons,match.horizons);
assert.deepEqual(partialRecovery.fit,match.fit);
assert.deepEqual(partialRecovery.selection.missing,match.selection.missing);
for(const h of none.selection.horizons)for(const p of h.recovery){
 assert.equal(p.restored,0);
 assert.deepEqual(p.metrics,h.systematic.metrics);
}
for(const h of partialRecovery.selection.horizons){
 for(const plan of h.recovery){
   assert(plan.restored<=plan.attempts);
   assert.equal(plan.restored,new Set(plan.recovered).size);
   if(plan.attempts>0){
     const prev=h.recovery.find(r=>r.order===plan.order&&r.attempts===plan.attempts-1);
     assert.deepEqual(plan.recovered.slice(0,prev.restored),prev.recovered);
     if(prev.restored===plan.restored)assert.deepEqual(prev.errors,plan.errors);
   }
 }
 assert.deepEqual(h.recovery[25].metrics,h.recovery[51].metrics);
 assert.deepEqual(h.recovery[25].recovered,partialRecovery.selection.recoverable.paths);
}
for(const forecastCorrelation of [-2,2,null,NaN,"0"])assert.throws(()=>run({forecastCorrelation}),RangeError);
for(const h of match.horizons)for(const a of h.metrics)
 assert.deepEqual(a.reading.adjusted,{...a.reading.updated,gain:0});
for(const readingCorrelation of [-1.1,1.1,null,NaN,"0"])assert.throws(()=>run({readingCorrelation}),RangeError);
assert.deepEqual(match.horizons,run({readingCorrelation:0}).horizons);
const extremes=[];
for(const readingCorrelation of [-1,.7,1]){
 const paired=run({readingCorrelation});
 if(Math.abs(readingCorrelation)===1)extremes.push(paired.horizons);
 for(const [i,h] of paired.horizons.entries())for(const [m,a] of h.metrics.entries()){
   const {reading,...latent}=a;
   const {reading:original,...reference}=match.horizons[i].metrics[m];
   assert.deepEqual(latent,reference);
   assert.equal(reading.updated.width,original.updated.width);
   assert.notEqual(reading.updated.error,original.updated.error);
 }
}
assert.deepEqual(match,run());
for(const [j,h] of extremes[0].entries()){
 const other=extremes[1][j];
 if((j+1)%2===0)assert.deepEqual(h,other);
 else for(const [m,a] of h.metrics.entries())assert.notEqual(a.reading.updated.error,other.metrics[m].reading.updated.error);
}
const matchedErrors=run({readingCorrelation:1,forecastCorrelation:1});
const mistakenErrors=run({readingCorrelation:1,forecastCorrelation:-1});
for(const [j,h] of matchedErrors.horizons.entries())for(const [m,a] of h.metrics.entries()){
 const removeAdjusted=({reading:{adjusted,...rest},...latent})=>({...latent,reading:rest});
 const other=mistakenErrors.horizons[j].metrics[m];
 assert.deepEqual(removeAdjusted(a),removeAdjusted(extremes[1][j].metrics[m]));
 assert.deepEqual(removeAdjusted(a),removeAdjusted(other));
 if(j===0){
   assert(a.reading.adjusted.gain>0);
   assert(other.reading.adjusted.gain<0);
 }
 if(j%2===1)assert.deepEqual(a.reading.adjusted,other.reading.adjusted);
}
assert.equal(matchedErrors.fit.coefficient,mistakenErrors.fit.coefficient);
assert.equal(match.fit.training,500);
assert.equal(match.fit.testing,1500);
for(const [i,h] of matchedErrors.fit.horizons.entries())for(const [m,a] of h.metrics.entries()){
 const b=mistakenErrors.fit.horizons[i].metrics[m];
 assert.equal(a.fitted,b.fitted);
 assert.equal(a.history,b.history);
 assert.ok(Math.abs(a.history-a.fitted-a.gain)<1e-10);
 assert.ok(a.standardError>=0);
}
for(const testCorrelation of [null,NaN,-1.1,1.1,"0"])assert.throws(()=>run({testCorrelation}),RangeError);
const shifted=run({readingCorrelation:1,forecastCorrelation:1,testCorrelation:-1});
assert.deepEqual(shifted.horizons,matchedErrors.horizons);
assert.deepEqual(shifted.selection.missing,matchedErrors.selection.missing);
assert.equal(shifted.fit.coefficient,matchedErrors.fit.coefficient);
for(const [j,h] of shifted.fit.horizons.entries())for(const [m,a] of h.metrics.entries()){
 const {metric,shifted:second,contrast,...original}=a;
 assert.ok(Math.abs(contrast.change-(second.gain-original.gain))<1e-10);
 if(j%2===1)assert.equal(contrast.standardError,0);
 const reference=matchedErrors.fit.horizons[j].metrics[m];
 assert.deepEqual(original,reference.shifted);
 if(j%2===1)assert.deepEqual(second,original);
 if(j===0)assert(original.gain>0&&second.gain<0);
}
assert.deepEqual(matchedErrors.adaptation,mistakenErrors.adaptation);
assert.deepEqual(matchedErrors.selection,mistakenErrors.selection);
assert.deepEqual(shifted.adaptation.refits,extremeRefits());
function extremeRefits(){
 return run({readingCorrelation:-1,testCorrelation:-1}).adaptation.refits;
}
assert.deepEqual(shifted.adaptation.refits.map(r=>r.n),[10,50,100,250,500]);
for(const h of shifted.adaptation.horizons)for(const a of h.metrics)for(const r of a.results){
 assert.ok(Math.abs(a.frozen-r.error-r.gain)<1e-10);
 assert.ok(r.standardError>=0);
}
for(const sim of [none,partialRecovery,match])for(const h of sim.selection.horizons){
 const {trials,rows}=h.repeated;
 assert.equal(trials,256);
 for(const row of rows){
   if([0,25].includes(row.attempts))assert.equal(row.different,0);
   for(const [i,order] of row.orders.entries()){
     assert.equal(order.counts.reduce((a,b)=>a+b),trials);
     assert.equal(order.choices.reduce((a,b)=>a+b),trials);
     if(sim!==partialRecovery){
       assert.equal(order.meanRecovered,sim===match?row.attempts:0);
       const single=h.recovery[i*26+row.attempts];
       assert.deepEqual(order.metrics.map(a=>a.change),single.metrics.map(a=>a.change));
     }
   }
 }
}
for(const sharedPercent of [-1,101,0.1,null,"50"])assert.throws(()=>run({sharedPercent}),RangeError);
const common=run({recoveryPercent:60,sharedPercent:100});
assert.deepEqual(common.fit,partialRecovery.fit);
assert.deepEqual(common.horizons,partialRecovery.horizons);
assert.deepEqual(common.selection.missing,partialRecovery.selection.missing);
for(const [j,h] of common.selection.horizons.entries()){
 const independent=partialRecovery.selection.horizons[j];
 for(const row of h.repeated.rows){
   const n=row.attempts,original=independent.repeated.rows[n];
   assert.equal(row.expectedRecovered,original.expectedRecovered);
   assert.equal(row.zeroProbability,n===0?1:.4);
   assert.equal(original.zeroProbability,.4**n);
   assert.deepEqual(row.orders[0].counts,row.orders[1].counts);
   for(const o of row.orders){
     assert(o.counts.every((count,k)=>!count||k===0||k===n));
     assert.equal(o.counts.reduce((sum,v)=>sum+v),256);
   }
 }
}
const reversed=run({actualPersistence:-.8});
const changed=run({noise:8});
for(const [j,h] of match.horizons.entries()){
 assert.equal(h.week,26+4*j);
 for(const [m,a] of h.metrics.entries()){
   assert.equal(a.better+a.worse+a.ties,2000);
   assert.equal(h.leadWeeks,4*(j+1));
   assert.equal(a.trend.closer+a.trend.farther+a.trend.tied,2000);
   assert.ok(Math.abs(a.trend.error-a.updated.error-a.trend.gain)<1e-10);
   assert.equal(a.trend.error,changed.horizons[j].metrics[m].trend.error);
   const other=changed.horizons[j].metrics[m].reading;
   assert.equal(a.reading.trendError,other.trendError);
   assert.equal(a.reading.baseline.error,other.baseline.error);
   assert(a.reading.baseline.width<other.baseline.width);
   assert(a.reading.updated.width>a.updated.width);
   assert(a.reading.reversals>0&&a.reading.reversals<match.count);
   assert.ok(Math.abs(a.updated.error-a.baseline.error-a.change)<1e-10);
   assert.ok(Math.abs(a.updated.inside/2000-.80)<.04);
   assert.ok(a.standardError>0);
   assert.deepEqual(a.baseline,changed.horizons[j].metrics[m].baseline);
   assert.equal(a.updated.width,reversed.horizons[j].metrics[m].updated.width);
 }
}
assert.ok(match.horizons[0].metrics.every(a=>a.change<0));
assert.ok(reversed.horizons[0].metrics[1].change>0);
assert.ok(reversed.horizons[0].metrics[2].change<0);
assert.ok(match.horizons.at(-1).metrics.every(a=>a.trend.gain>0));
const mismatch=run({actualPersistence:1,persistence:-.8,actualNoise:.5});
assert.ok(mismatch.horizons.every(h=>h.metrics[1].trend.gain<0));
assert.ok(mismatch.horizons.at(-1).metrics[0].trend.gain>0);
const late=run({now:26,anchor:{week:20,sizes:[170,149,30]},step:6});
assert.deepEqual(late.revisions,[]);
assert.equal(late.omissions.length,1);
assert.equal(match.omissions.length,10);
const sameWorld=run({stressNoise:3,stressPersistence:.5});
assert.deepEqual(sameWorld.visitDecisions.map(p=>p.metrics.map(c=>c.mask)),match.visitDecisions.map(p=>p.metrics.map(c=>c.mask)));
for(const p of sameWorld.visitDecisions)for(const {test,stress} of p.metrics){
 assert.ok(Math.abs(test.latent-stress.error)<1e-10);
 assert.ok(Math.abs(stress.gainChange)<1e-10);
 assert.equal(stress.better,test.better);
 assert.equal(stress.worse,test.worse);
 for(const c of p.metrics){
   assert.ok(Math.abs(c.interaction)<1e-10 && c.interactionStandardError<1e-10);
   assert.deepEqual(c.lostBenefit,[]);
 }
}
for(const invalid of [{stressNoise:0},{stressPersistence:1.1}])assert.throws(()=>run(invalid),RangeError);
const {visitDecisions}=require("../src/joint_cohort");
const perturbed=structuredClone(match);
for(const visitPenalty of [-1,4.1,NaN,null]){
 assert.throws(()=>visitDecisions({...match,inputs:{visitPenalty}}),RangeError);
 assert.throws(()=>visitDecisions({...match,inputs:{stressExtra:visitPenalty}}),RangeError);
}
for(const row of visitDecisions({...match,inputs:{visitPenalty:0}}))for(const c of row.metrics){
 assert.equal(c.penalized.mask,c.robust.mask);
 assert.equal(c.penalized.testMinimum,c.robust.testMinimum);
}
for(const p of perturbed.omissions)for(const metric of p.metrics)for(const c of metric.combinations){
 c.latent=100-c.latent;
 c.test.latent=100-c.test.latent;
 for(const world of [c.test,c.stress,c.noiseOnly,c.growthOnly])world.gain=c.mask*10;
}
const choices=rows=>rows.map(p=>p.metrics.map(c=>[c.mask,c.robust.mask,c.penalized.mask]));
assert.deepEqual(choices(visitDecisions(perturbed)),choices(match.visitDecisions));
const {sharedVisits}=require("../src/joint_cohort");
assert.deepEqual(sharedVisits(perturbed).map(v=>v.mask),match.sharedVisits.map(v=>v.mask));
assert.deepEqual(match.sharedVisits.map(v=>v.outcomes.length),[12,9,6,3]);
assert.equal(late.sharedVisits.length,1);
const {sequencePlan}=require("../src/joint_cohort");
const scheduleWith=sequenceBudget=>sequencePlan({...match,inputs:{...match.inputs,sequenceBudget}});
for(const v of [-1,1.5,241,null])assert.throws(()=>scheduleWith(v),RangeError);
assert.equal(late.sequence.visits.length,1);
assert.ok(scheduleWith(0).visits.every(v=>v.mask===0&&v.metrics.every(m=>m.gain===0)));
assert.ok(match.sequence.visits.every(v=>v.cost<=2&&v.remaining>=0));
const underBudget=scheduleWith(2);
assert.equal(underBudget.spent,2);
assert.equal(scheduleWith(0).evaluated,1);
assert.equal(scheduleWith(240).evaluated,7**4);
for(const total of [1,2,3,4,6,8]){
 const plan=scheduleWith(total);
 assert.ok(plan.optimal.spent<=total&&plan.widthGap>=-1e-9);
 assert.ok(plan.optimal.visits.every(v=>v.remaining>=0&&v.cost<=2));
}
const modified=structuredClone(match);
modified.selection.horizons.at(-1).recoveryData.evaluation.at(-1).reading.fill(999);
{
 const {calibration:updated,...other}=sequencePlan(modified);
 const {calibration:initial,...reference}=match.sequence;
 assert.deepEqual(other,reference);
 assert.deepEqual(updated.monitor.replay.slice(0,-1),initial.monitor.replay.slice(0,-1));
 assert.equal(updated.monitor.replay.at(-1).adaptive.width,initial.monitor.replay.at(-1).adaptive.width);
 assert.notEqual(updated.rows.at(-1).original.intervalScore,initial.rows.at(-1).original.intervalScore);
 assert.deepEqual(updated.rows.slice(0,-3),initial.rows.slice(0,-3));
 for(const [i,row] of updated.rows.entries())for(const key of ["originalFit","refit"])
   assert.equal(row[key].width,initial.rows[i][key].width);
}
for(const h of modified.selection.horizons)for(const row of h.recoveryData.evaluation.slice(375)){
 row.latent.fill(999);
 row.reading.fill(999);
 row.firstScan?.fill(999);
}
assert.deepEqual(sequencePlan(modified).gate,match.sequence.gate);
assert.equal(scheduleWith(0).gate.choice,"optimal");
const capped=visitCaps=>sequencePlan({...match,inputs:{...match.inputs,visitCaps}}).repeated;
for(const bad of [[null],null,[0,0,0,41],[-2,0,0,0],[0,0,.5,0]])
 assert.throws(()=>capped(bad),RangeError);
const multiple=capped([null,-1,1,-1]),early=capped([null,-1,1,null]);
assert.deepEqual(multiple.decisions.slice(0,3),early.decisions.slice(0,3));
assert.deepEqual(multiple.adaptive.visits.slice(0,3),early.adaptive.visits.slice(0,3));
assert.ok(multiple.adaptive.visits.every((v,i)=>v.cost<=[2,0,1,0][i]&&v.remaining>=0));
assert.equal(capped([-1,-1,-1,-1]).adaptive.spent,0);
assert.equal(match.sequence.repeated.gain,0);
const ward=slots=>sequencePlan({...match,inputs:{...match.inputs,hospitalSlots:slots}}).hospital;
for(const bad of [-1,376,1.5,null])assert.throws(()=>ward(bad),RangeError);
const fullWard=ward(375),closedWard=ward(0);
assert.deepEqual(fullWard.rotation,fullWard.fixed);
const arrivals=arrivalWeeks=>sequencePlan({...match,inputs:{...match.inputs,arrivalWeeks,hospitalSlots:375}}).hospital;
for(const bad of [null,0,27,2.5])assert.throws(()=>arrivals(bad),RangeError);
assert.deepEqual(arrivals(1),fullWard);
const spreadWard=arrivals(26);
const {slotResources}=require("../src/joint_cohort");
const usual={operators:3,scanners:2,days:5,hours:8,minutes:70};
const capacity=slotResources({usual,weeks:{2:{operators:1},3:{scanners:0},4:{hours:1}}},10);
assert.equal(capacity(375,1).slots,60);
assert.equal(capacity(375,2).slots,30);
assert.equal(capacity(375,3).slots,0);
assert.equal(capacity(375,4).slots,0);
const timedCapacity=slotResources({usual:{...usual,minutes:30,shiftMinutes:360,breakMinutes:30,stagger:180},weeks:{}},10);
assert.equal(timedCapacity(375,1).capacity,90);
const {bookingWindows,availableWindow}=require("../src/joint_cohort");
{
 const base={...usual,operators:3,scanners:3,operatorSkills:[0,7,1],scannerSkills:[7,0,2]};
 const get=slotResources({usual:base,weeks:{2:{scannerOrder:[2]},3:{operatorOrder:[3,1],operators:2}}},3);
 const fits=r=>availableWindow(bookingWindows(r),1,true,7,r)?.pair;
 assert.equal(fits(get(10,1)),undefined);
 assert.equal(fits(get(10,2)),2);
 assert.deepEqual(get(10,2).scannerOrder,[2,1,3]);
 assert.deepEqual(get(10,3).operatorOrder,[1,2]);
 assert.equal(fits(get(10,3)),undefined);
 for(const scannerOrder of [[1,1],[0],[-1],[376],[null],[1.1],["2"],Array(2),"1"]){
   assert.throws(()=>slotResources({usual:base,weeks:{1:{scannerOrder}}},3),RangeError);
 }
}
{
 const profiles={...usual,operators:3,scanners:3,days:1,hours:1,minutes:30,
   operatorSkills:[1,3,7],scannerSkills:[7,5,6],oddSkills:3};
 const get=slotResources({usual:profiles,weeks:{2:{scannerSkills:[0,0]}}},3);
 const normal=get(10,1),override=get(10,2);
 const choose=(r,m)=>availableWindow(bookingWindows(r),30,true,m,r)?.pair;
 assert.equal(choose(normal,1),1);
 assert.equal(choose(normal,2),3);
 assert.equal(choose(normal,4),undefined);
 assert.equal(choose(normal,3),undefined);
 assert.equal(choose(override,1),3);
 assert.equal(choose(get(10,3),1),1);
 for(const scannerSkills of [[8],[-1],[null],[1.5],["1"],Array(2),Array(376).fill(1),"7"]){
   assert.throws(()=>slotResources({usual:profiles,weeks:{1:{scannerSkills}}},3),RangeError);
 }
}
{
 const {moveOne,repackWeek}=require("../src/joint_cohort");
 const capabilities={oddSkills:1,evenSkills:6,pairs:2,hours:1,days:1};
 const free=bookingWindows(capabilities);
 assert.equal(availableWindow(free,30,true,3,capabilities),null);
 assert.equal(availableWindow(free,30,true,6,capabilities).pair,2);
 assert.equal(availableWindow(free,30,true,1,capabilities).pair,1);
 assert.equal(repackWeek(capabilities,[],{mask:7,start:0,end:30}),null);
 free[0].start=30;
 assert.equal(moveOne(free,[{day:1,pair:1,start:0,end:30,mask:1}],{mask:1,start:0,end:60},capabilities),null);
 assert.throws(()=>slotResources({usual:{...usual,oddSkills:8},weeks:{}},1),RangeError);
}
{
 const {moveOne}=require("../src/joint_cohort");
 const tails=[{day:1,pair:1,start:30,end:45},{day:1,pair:2,start:0,end:30}];
 const booked=[{day:1,pair:1,start:0,end:30,path:1}];
 const snapshot=structuredClone([tails,booked]);
 const req={start:0,end:45,path:2};
 const result=moveOne(tails,booked,req);
 assert.deepEqual(result.bookings.map(b=>[b.path,b.pair,b.start,b.end]),[[1,2,0,30],[2,1,0,45]]);
 assert.deepEqual(result.windows.map(w=>w.start),[45,30]);
 assert.equal(moveOne(tails,booked,{...req,end:46}),null);
 assert.equal(moveOne(tails.slice(0,1),booked,req),null);
 assert.deepEqual([tails,booked],snapshot);
}
{
 const {repackWeek}=require("../src/joint_cohort");
 const resources={pairs:2,days:1,hours:1};
 const accepted=[[1,0,20],[1,20,40],[2,0,40]].map(([pair,start,end],path)=>({day:1,pair,start,end,path}));
 const original=structuredClone(accepted);
 const request={path:3,start:0,end:40};
 const trial=repackWeek(resources,accepted,request);
 assert.deepEqual(trial.bookings.map(b=>[b.path,b.pair,b.start,b.end]),[[0,1,40,60],[1,2,40,60],[2,1,0,40],[3,2,0,40]]);
 assert.equal(trial.moves.length,3);
 assert.equal(repackWeek(resources,accepted,{...request,end:41}),null);
 assert.deepEqual(accepted,original);
}
const windows=bookingWindows(timedCapacity(375,1));
assert.equal(availableWindow(windows,166),null);
assert.equal(availableWindow(windows,165).start,0);
const gaps=[{day:1,pair:1,start:0,end:75},{day:1,pair:2,start:5,end:35}];
assert.equal(availableWindow(gaps,30).pair,1);
assert.equal(availableWindow(gaps,30,true).pair,2);
assert.equal(availableWindow(gaps,75,true).pair,1);
assert.equal(availableWindow(gaps,76,true),null);
assert.equal(availableWindow([...gaps,{day:2,pair:1,start:0,end:30}],30,true).pair,2);
assert.equal(bookingWindows({...timedCapacity(375,1),breakMinutes:360}).length,0);
assert.equal(capacity(10,5).slots,10);
assert.deepEqual(capacity(60,5).limiting,["Manual limit","Scanners"]);
for(const weeks of [null,[],{11:{}},{2:{days:8}},{1:{minutes:0}},{1:{hours:2.5}},{1:{operator:4}}])
 assert.throws(()=>slotResources({usual,weeks},10),RangeError);
assert.throws(()=>slotResources({usual:{},weeks:{}},10),RangeError);
assert.equal(spreadWard.rotation.meanError,fullWard.rotation.meanError);
assert.equal(spreadWard.rotation.spent,fullWard.rotation.spent);
const variedSlots=weeklySlots=>sequencePlan({...match,inputs:{...match.inputs,arrivalWeeks:6,hospitalSlots:65,weeklySlots}}).hospital;
for(const bad of [null,[],{0:1},{"01":1},{99:1},{1:-1},{1:376},{1:1.5},{2:null}])
 assert.throws(()=>variedSlots(bad),RangeError);
const steady=variedSlots({}),variable=variedSlots({7:20,8:0,9:95});
for(const name of ["rotation","fixed"]){
 const rows=variable[name].rounds;
 assert.deepEqual(rows.slice(0,6),steady[name].rounds.slice(0,6));
 assert.deepEqual(rows.slice(6,10).map(r=>r.slots),[20,0,95,65]);
 assert.equal(rows[7].spent,0);
 assert.ok(rows.every(r=>r.unused>=0&&r.served+r.unused===r.slots));
}
assert.equal(spreadWard.rotation.rounds.flatMap(r=>r.groups).reduce((n,g)=>n+g.due,0),375*4);
assert.ok(spreadWard.rotation.rounds.some(r=>r.groups.length===4&&r.week===null));
const financed=budget=>sequencePlan({...match,inputs:{...match.inputs,hospitalBudget:budget}}).hospital;
for(const invalid of [-1,90001,null,1.5])assert.throws(()=>financed(invalid),RangeError);
for(const budget of [0,1,499,90000]){
 const h=financed(budget);
 for(const run of [h.rotation,h.fixed]){
   assert.equal(run.spent+run.remaining,budget);
   assert.equal(run.spent,run.cases.reduce((a,c)=>a+c.spent,0));
   assert.ok(run.remaining>=0);
   for(const c of run.cases)assert.equal(c.denied,c.denials.length);
 }
}
assert.deepEqual(financed(90000),match.sequence.hospital);
assert.ok(closedWard.rotation.cases.every(c=>c.spent===0));
for(const c of fullWard.rotation.cases)assert.deepEqual(c.masks,match.sequence.repeated.adaptive.visits.map(v=>v.mask));
for(const d of match.sequence.disruptions){
 assert.ok(d.recovery.width<=d.recovery.missedWidth+1e-7);
 assert.equal(d.recovery.spent+d.recovery.remaining,match.sequence.sequenceBudget);
 for(const v of d.visits)if(v.week<=d.onset+base.step){
   assert.equal(v.replanned,v.outage);
   assert.equal(v.replannedNoise,v.both);
 }
 assert.equal(d.spent+d.remaining,match.sequence.sequenceBudget);
 for(const v of d.visits)if(v.week<=d.onset){
   assert.equal(v.baseline,v.outage);
   assert.equal(v.baseline,v.noise);
   assert.equal(v.baseline,v.both);
 }
}
for(const d of sameWorld.sequence.disruptions){
 assert.equal(d.average.noise,d.average.baseline);
 assert.equal(d.average.both,d.average.outage);
}
for(const d of scheduleWith(0).disruptions)assert.equal(d.average.both,d.average.baseline);
const overlap=structuredClone(match);
overlap.sequenceValidation[0].path=1626;
assert.throws(()=>sequencePlan(overlap),RangeError);
const rescored=sequencePlan(modified).accuracy;
assert.equal(rescored.selectionError,match.sequence.accuracy.selectionError);
assert.deepEqual(rescored.visits.map(v=>v.mask),match.sequence.accuracy.visits.map(v=>v.mask));
assert.notEqual(rescored.visits[0].metrics[0].error,match.sequence.accuracy.visits[0].metrics[0].error);
assert.ok(match.sequence.accuracy.selectionError<=match.sequence.optimal.selectionError+1e-9);
assert.notDeepEqual(visitDecisions(perturbed),match.visitDecisions);
for(const c of perturbed.omissions[0].metrics[0].combinations)c.selectionError=1;
assert.equal(visitDecisions(perturbed)[0].metrics[0].mask,0);
for(const visitResources of [[0,1,2,0],[-1,1,2,0,2],[1,1,1,1,41],[1,1,1,.5,3]])
 assert.throws(()=>run({visitResources}),RangeError);
assert.deepEqual(match.visitPlans.map(p=>p.cost),[0,1,1,2,1,2,2,3]);
for(const p of match.omissions)for(const metric of p.metrics)for(const key of ["latent","reading"]){
 metric.scores.forEach((s,d)=>{
   assert.equal(s[key].without,metric.combinations[7^(1<<d)][key]);
   assert.equal(s[key].with,metric.combinations[7][key]);
 });
}
const independent=run({headAbdomen:0,headFemur:0,residual:0});
for(const pair of independent.omissions)for(const metric of pair.metrics)for(const s of metric.scores){
 if(s.omitted!==metric.metric)assert.equal(s.latent.tied,750);
}
assert.equal(match.revisions.length,6);
for(const pair of match.revisions){
 assert.ok(pair.issued<pair.week);
 for(const metric of pair.metrics)for(const s of [metric.reading,metric.latent]){
   assert.equal(s.better+s.worse+s.tied,750);
 }
}
assert.equal(late.updateWeek,32);
assert.equal(late.horizons[0].leadWeeks,6);
console.log(match.horizons.at(-1).metrics.map(a=>[a.metric,a.updated.error,a.trend.error,a.trend.closer]));
assert.deepEqual(late.horizons.map(h=>h.week),[38]);
console.log("Paired replay, matched coverage, assumption isolation, reversal and delayed visit passed");

const seen=new Set();
for(let batch=1;batch<=5;batch++){
 const seeds=jointBatch(base.seed,batch);
 const {adaptation:trial,selection}=run({...seeds,readingCorrelation:.7,testCorrelation:-.7});
 assert.deepEqual(selection.choice,selection.horizons[0].choice);
 for(const h of selection.horizons){
   assert.equal(h.choice.error,Math.min(...h.candidates.map(c=>c.error)));
   for(const a of h.metrics){
     assert.ok(Math.abs(a.selected-a.matched.error-a.matched.gain)<1e-10);
     if(h.week===selection.week)assert.deepEqual(a.matched,{error:a.selected,gain:0,standardError:0});
   }
 }
 const last=selection.horizons.at(-1);
 console.log("Divergence",batch,selection.horizons.map(h=>h.recovery.slice(0,26)
   .filter((p,n)=>p.weight!==h.recovery[n+26].weight).length));
 for(const h of selection.horizons){
   assert.equal(h.recovery.length,52);
   for(const p of h.recovery){
     if(p.restored===0)assert.deepEqual(p.metrics,h.systematic.metrics);
     if(p.restored===25){
       assert.equal(p.weight,h.stability.weight);
       for(const a of p.metrics)assert.equal(a.change,0);
     }
   }
 }
 if(batch===2){
   for(const p of last.recovery)if(p.restored%5===0)
     console.log("restore",p.order,p.restored,p.label,p.metrics[2].highChange);
   const femur=last.systematic.metrics.find(a=>a.metric==="Femur Length");
   assert.equal(selection.missing.high,65);
   assert(femur.change<0&&femur.highChange>0);
 }
 assert.equal(new Set(selection.missing.paths).size,25);
 assert(selection.missing.paths.every(i=>i>1000&&i<=1250));
 console.log("Missing",batch,selection.missing.high,selection.horizons.map(h=>h.systematic.weight!==h.stability.weight),
   last.systematic.metrics.map(a=>[a.change.toFixed(4),a.highChange?.toFixed(4)]));
 console.log("Omissions",batch,selection.horizons.map(h=>h.stability.changes),last.metrics.map(a=>a.maxSpan.toFixed(4)));
 for(const h of selection.horizons){
   assert.equal(h.omissions.length,10);
   assert.equal(h.stability.changes,h.omissions.filter(o=>o.weight!==h.stability.weight).length);
   for(const a of h.metrics)assert(a.maxSpan>=a.meanSpan&&a.meanSpan>=0);
 }
 console.log("Horizon",batch,selection.choice.label,last.choice.label,last.metrics.map(a=>a.matched.gain.toFixed(5)));
 assert.equal(selection.validation,250);
 assert.equal(selection.testing,750);
 assert.equal(selection.choice.error,Math.min(...selection.candidates.map(c=>c.error)));
 for(const h of selection.horizons)for(const a of h.metrics){
   assert.ok(Math.abs(a.frozen-a.selected-a.gain)<1e-10);
   assert.ok(a.standardError>=0);
 }
 console.log("selected",batch,selection.choice.label,selection.horizons[0].metrics.map(a=>a.gain.toFixed(4)),
   selection.horizons.at(-1).metrics.map(a=>a.gain.toFixed(4)));
 const comparison=trial.horizons[0].metrics.map(a=>a.results[0].error-a.results.at(-1).error);
 console.log("recalibration",batch,"error at 10 minus 500",comparison.map(x=>x.toFixed(4)),
   "500 gain",trial.horizons[0].metrics.map(a=>a.results.at(-1).gain.toFixed(4)));
 seen.add(seeds.seed);
 seen.add(seeds.noiseSeed);
 const summarize=r=>r.horizons[0].metrics.map(a=>a.change.toFixed(3));
 const paired=run(seeds),stress=run({...seeds,actualPersistence:-.8});
 if(batch===1)assert.deepEqual(paired.horizons,match.horizons);
 console.log(batch,summarize(paired),summarize(stress));
}
assert.equal(seen.size,10);
assert.throws(()=>jointBatch(73,6),RangeError);
