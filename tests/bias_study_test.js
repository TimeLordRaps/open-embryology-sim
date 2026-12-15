"use strict";
const assert=require("node:assert/strict");
const {jointCohortData}=require("../src/joint_cohort");
const {individualGrowth,syntheticReadings,scoreGrowth}=require("../src/individual_growth");
const inputs={anchor:{week:18,sizes:[149,125,26]},now:18,seed:73,noiseSeed:39713,step:4,persistence:.5,
 spread:3,noise:6,headAbdomen:.8,headFemur:.6,residual:.5,actualNoise:6,actualPersistence:.5,biasShare:.8};
const {model,reading}=jointCohortData(inputs);
const weeks=model.linked.map(x=>x.week);
const samples=model.paths.map(truth=>({truth,visits:[]}));
for(const [j,week] of weeks.entries())for(const s of samples)s.visits.push({week,sizes:s.truth[j].map(reading)});
const pattern=weeks.slice(0,-1).flatMap(week=>[0,1,2].map(metric=>({week,metric})));
const make=(share,data=samples,mask=pattern)=>syntheticReadings(data,weeks,mask,inputs,share);
const original=make(0),mixed=make(.8),constant=make(1);
const close=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<t,a+" vs "+b);
for(const share of [-1,.5+1,null,NaN,"0"])assert.throws(()=>make(share),RangeError);
assert.throws(()=>make(.5,samples,[{week:38,metric:0}]),RangeError);
for(const [i,s] of samples.entries()){
 assert.deepEqual(original[i].values,s.visits.slice(0,-1).flatMap(v=>v.sizes));
 for(const [k,{metric}] of pattern.entries()){
   const size=s.truth[Math.floor(k/3)][metric];
   close(constant[i].values[k]-size,constant[i].offsets[metric]);
   close(mixed[i].values[k]-size,Math.sqrt(.8)*constant[i].offsets[metric]+Math.sqrt(.2)*(original[i].values[k]-size));
 }
}
const error=(i,k)=>mixed[i].values[k]-samples[i].truth[Math.floor(k/3)][k%3];
const moment=(a,b)=>mixed.reduce((sum,_,i)=>sum+error(i,a)*error(i,b),0)/mixed.length/36;
close(moment(0,0),1,.1);
close(moment(0,3),.8,.1);
close(moment(0,1),0,.08);
const fit=(i,biasShare=.8)=>individualGrowth({...inputs,biasShare},weeks,pattern.map((slot,k)=>({...slot,value:mixed[i].values[k]})));
const selected=fit(0),study=scoreGrowth(selected,mixed,samples);
const baseline=scoreGrowth(fit(0,0),mixed,samples);
for(const i of [0,1,37,1999]){
 const full=fit(i),one=scoreGrowth(selected,[mixed[i]],[samples[i]]);
 const final=samples[i].truth.at(-1);
 for(const key of ["sizes","rates","offsets"])for(const [m,stat] of one[key].entries()){
   const row=key==="offsets"?full.offsets[m]:full.updated.at(-1)[key][m];
   const target=key==="offsets"?mixed[i].offsets[m]:key==="sizes"?final[m]:(final[m]-samples[i].truth.at(-2)[m])/4;
   close(stat.absoluteError,Math.abs(row.mean-target));
   close(stat.width,row.high-row.low);
   assert.equal(stat.inside,Number(row.low<=target&&target<=row.high));
 }
}
const modified=structuredClone(samples);
for(const sample of modified){
 sample.truth.at(-1)[0]+=1000;
 sample.visits.at(-1).sizes[2]-=1000;
}
assert.deepEqual(make(.8,modified),mixed);
const changed=scoreGrowth(selected,mixed,modified);
assert.equal(changed.sizes[0].inside,0);
assert.deepEqual(changed.offsets,study.offsets);
assert.deepEqual(changed.sizes[1],study.sizes[1]);
for(const group of Object.values(study))for(const stat of group)close(stat.inside/2000,.8,.05);
console.log("Week 38 head",baseline.sizes[0],study.sizes[0],"offset",study.offsets[0]);
console.log("Generated error moments",moment(0,0),moment(0,3),moment(0,1));
const {evaluateGrowth}=require("../src/individual_growth");
const {jointBatch}=require("../src/joint_cohort");
const evaluate=config=>{
 const task=evaluateGrowth(config);
 for(let i=1;i<=5;i++)assert.deepEqual(task.next(),{value:i,done:false});
 const result=task.next();
 assert.equal(result.done,true);
 return result.value;
};
const config={inputs:{...inputs,batch:1},weeks,pattern,generatedShare:.8};
const check=evaluate(config);
assert.equal(check.count,10000);
assert.deepEqual(evaluate(config),check);
const alternative=evaluate({...config,inputs:{...inputs,...jointBatch(73,5)}});
assert.deepEqual(alternative.batches,check.batches);
const streamSeeds=new Set();
for(const b of [...Array.from({length:5},(_,i)=>jointBatch(73,i+1)),...check.batches]){
 for(const seed of [b.seed,b.noiseSeed,(b.noiseSeed^0xb762fc23)>>>0]){
   assert.ok(!streamSeeds.has(seed));
   streamSeeds.add(seed);
 }
}
const frozen=structuredClone(config);
const inFlight=evaluateGrowth(frozen);
inFlight.next();
frozen.inputs.actualNoise=1;
frozen.pattern.pop();
let end;
do{end=inFlight.next()}while(!end.done);
assert.deepEqual(end.value,check);
const first=check.batches[0];
const fresh={...inputs,seed:first.seed,noiseSeed:first.noiseSeed};
const direct=jointCohortData(fresh);
const comparison=direct.model.paths.map(truth=>({truth,visits:[]}));
for(const [j,week] of weeks.entries())for(const s of comparison)s.visits.push({week,sizes:s.truth[j].map(direct.reading)});
const draws=syntheticReadings(comparison,weeks,pattern,fresh,.8);
assert.deepEqual(first.selected,scoreGrowth(selected,draws,comparison));
assert.deepEqual(first.independent,scoreGrowth(fit(0,0),draws,comparison));
for(const key of ["sizes","rates","offsets"])for(const [m,summary] of check.summary[key].entries()){
 const values=check.batches.map(b=>b.selected[key][m].absoluteError-b.independent[key][m].absoluteError);
 close(summary.meanChange,summary.selected.absoluteError-summary.independent.absoluteError);
 close(summary.minimumChange,Math.min(...values));
 close(summary.maximumChange,Math.max(...values));
 close(summary.selected.coverage,check.batches.reduce((t,b)=>t+b.selected[key][m].inside,0)/10000);
}
const parity=evaluate({...config,inputs:{...config.inputs,biasShare:0},pattern:[]});
for(const b of parity.batches)assert.deepEqual(b.selected,b.independent);
assert.throws(()=>evaluate({...config,weeks:weeks.slice(0,-1)}),RangeError);
console.log("Additional batches",check.summary.sizes[0]);
console.log("Changes",check.batches.map(b=>b.selected.sizes[0].absoluteError-b.independent.sizes[0].absoluteError));
assert.ok(check.summary.sizes[0].maximumChange<0);
const mismatch=evaluate({...config,inputs:{...config.inputs,noise:3,actualNoise:3,actualPersistence:-.8,readingNoise:[10,5,.5]},
 pattern:pattern.filter((_,i)=>[0,2,3,4].includes(i))});
assert.ok(mismatch.summary.sizes[0].minimumChange>0);
console.log("Partial and mismatched",mismatch.summary.sizes[0]);
assert.throws(()=>evaluate({...config,inputs:{...config.inputs,seed:check.batches[0].seed}}),/overlap/);
const {growthFactors}=require("../src/individual_growth");
function factorial(settings){
 const run=growthFactors(settings);
 for(let j=0;j<80;j++)assert.deepEqual(run.next(),{done:false,value:1+j%5});
 const result=run.next();
 assert.equal(result.done,true);
 return result.value;
}
const combined=factorial(mismatch.settings);
const {scenarios,effects}=combined.factorStudy;
assert.deepEqual(scenarios[0].batches,check.batches);
assert.deepEqual(scenarios[15].batches,mismatch.batches);
assert.deepEqual(combined.summary,mismatch.summary);
for(const [mask,scenario] of scenarios.entries()){
 assert.deepEqual(scenario.batches.map(b=>[b.seed,b.noiseSeed]),check.batches.map(b=>[b.seed,b.noiseSeed]));
 const {pattern:slots,inputs:params}=scenario.settings;
 assert.deepEqual(slots,mask&1?mismatch.settings.pattern:pattern);
 assert.equal(params.actualNoise,mask&2?3:6);
 assert.deepEqual(params.readingNoise,mask&4?[10,5,.5]:[6,6,6]);
 assert.equal(params.actualPersistence,mask&8?-.8:.5);
}
function orders(items){
 if(!items.length)return [[]];
 return items.flatMap(i=>orders(items.filter(j=>j!==i)).map(tail=>[i,...tail]));
}
for(const key of Object.keys(effects))for(const [m,rows] of effects[key].entries()){
 const gap=i=>scenarios[i].summary[key][m].meanChange;
 const expected=[0,0,0,0];
 for(const order of orders([0,1,2,3])){
   let index=0;
   for(const i of order){
     const next=index+2**i;
     expected[i]+=(gap(next)-gap(index))/24;
     index=next;
   }
 }
 for(const [i,row] of rows.entries()){
   close(row.contribution,expected[i]);
   close(row.alone,gap(2**i)-gap(0));
   close(row.last,gap(15)-gap(15-2**i));
   assert.equal(row.comparisons.length,8);
 }
 close(rows.reduce((n,x)=>n+x.contribution,0),gap(15)-gap(0));
}
console.table(effects.sizes[0].map(({comparisons,...x})=>x));
console.log("Head gaps",scenarios.map(x=>x.summary.sizes[0].meanChange.toFixed(3)));
const batchGaps=scenarios.map(s=>s.batches.map(b=>b.selected.sizes[0].absoluteError-b.independent.sizes[0].absoluteError));
console.log("Matched growth gap range across separate batches",Math.min(...batchGaps.slice(0,8).flat()),Math.max(...batchGaps.slice(0,8).flat()));
console.log("Changed growth gap range across separate batches",Math.min(...batchGaps.slice(8).flat()),Math.max(...batchGaps.slice(8).flat()));
assert.ok(scenarios.slice(0,8).every(s=>s.summary.sizes[0].meanChange<0));
assert.ok(scenarios.slice(8).every(s=>s.summary.sizes[0].meanChange>0));
console.log(JSON.stringify(effects.sizes[0].map(({comparisons,...stats})=>stats)));
assert.ok(Math.max(...batchGaps.slice(0,8).flat())<0);
assert.ok(Math.min(...batchGaps.slice(8).flat())>0);
const identical=factorial({...config,inputs:{...config.inputs,biasShare:0}});
for(const rows of Object.values(identical.factorStudy.effects))
 for(const factors of rows)for(const f of factors)assert.equal(f.contribution,0);
const {adaptiveGrowth,scoreAdaptive}=require("../src/individual_growth");
const adaptive=adaptiveGrowth(inputs,weeks,pattern);
const single=adaptive(mixed[0].values,true);
for(let n=0;n<=pattern.length;n++){
 const model=adaptiveGrowth({...inputs,actualPersistence:-1,actualNoise:9,transition:{after:26,persistence:1}},weeks,pattern.slice(0,n));
 const partial=model(mixed[0].values.slice(0,n),true);
 assert.deepEqual(single.history.slice(0,n),partial.history);
 close(partial.weights.reduce((a,b)=>a+b),1);
 if(n<=3)for(const weight of partial.weights)close(weight,1/3);
}
assert.throws(()=>adaptive([1]),RangeError);
assert.throws(()=>adaptiveGrowth(inputs,weeks,[{week:38,metric:0}]),RangeError);
assert.deepEqual(scoreAdaptive(adaptive,draws,comparison,4),first.persistenceErrors);
const hidden=structuredClone(comparison);
hidden[0].truth.at(-1)[0]+=1000;
assert.notDeepEqual(scoreAdaptive(adaptive,draws,hidden,4),first.persistenceErrors);
for(const [name,report] of [["matched",check],["mismatched",mismatch]]){
 const x=report.summary.sizes[0];
 console.log(name,x.selected.absoluteError,x.persistenceErrors);
 console.log(report.batches.map(b=>b.persistenceErrors.sizes[0].adaptive-b.selected.sizes[0].absoluteError));
}
for(const report of [check,mismatch]){
 for(const key of ["sizes","rates"])for(const [m,s] of report.summary[key].entries()){
   for(const mode of ["adaptive","equal"]){
     const mean=report.batches.reduce((sum,b)=>sum+b.persistenceErrors[key][m][mode],0)/5;
     close(mean,s.persistenceErrors[mode]);
   }
 }
}
assert.ok(check.batches.every(b=>b.persistenceErrors.sizes[0].adaptive>b.selected.sizes[0].absoluteError));
assert.ok(mismatch.batches.every(b=>b.persistenceErrors.sizes[0].adaptive<b.selected.sizes[0].absoluteError));
console.log("Adaptive vs equal by batch",mismatch.batches.map(b=>b.persistenceErrors.sizes[0].adaptive-b.persistenceErrors.sizes[0].equal));
const {growthInterval,growthProbability}=require("../src/individual_growth");
for(const [z,p] of [[0,.5],[1,.8413447460685429],[1.2815515655446004,.9],[-1.959963984540054,.025],[10,1]])close(growthProbability(z),p,1e-11);
const split=growthInterval([-10,0,10],[1,1,1],[.5,0,.5]);
close(split.low,-10.841621233572914,1e-8);
close(split.high,10.841621233572914,1e-8);
const one=growthInterval([-1,2,3],[1,2,3],[0,1,0]);
close(one.low,2-2*1.2815515655446004,1e-8);
close(one.high,2+2*1.2815515655446004,1e-8);
const switching=evaluate({...config,inputs:{...config.inputs,actualPersistence:.8,transition:{after:26,persistence:-.8}}});
for(const [scenario,report] of [["matched",check],["mismatched",mismatch],["switch",switching]]){
 const head=report.summary.sizes[0];
 console.log("INTERVAL",scenario,JSON.stringify(head));
 for(const key of ["sizes","rates"])for(const [m,s] of report.summary[key].entries())for(const name of ["equal","adaptive","discounted"]){
   const scores=report.batches.map(b=>b.persistenceErrors[key][m].intervals[name]);
   const interval=s.persistenceErrors.intervals[name];
   close(interval.coverage,scores.reduce((a,b)=>a+b.inside,0)/report.count);
   close(interval.width,scores.reduce((a,b)=>a+b.width,0)/scores.length);
   assert.ok(interval.intervalScore>=interval.width&&interval.width>0);
 }
}
// Check penalties on each side and inclusive coverage at a boundary.
for(const [target,inside,score] of [[-1,0,12],[0,1,2],[1,1,2],[2,1,2],[4,0,22]]){
 const vector=[target,target,target],zeros=[0,0,0];
 const band=vector.map(()=>({low:0,high:2}));
 const row={sizes:zeros,rates:zeros,intervals:{sizes:band,rates:band}};
 const measured=scoreAdaptive(()=>({adaptive:row,equal:row,discounted:row}),[{values:[]}],[{truth:[zeros,vector]}],1);
 assert.deepEqual(measured.sizes[0].intervals.adaptive,{width:2,inside,intervalScore:score});
}
for(const retention of [null,-.1,1.1,NaN,"1"])assert.throws(()=>adaptiveGrowth({...inputs,retention},weeks,pattern),RangeError);
const retained=adaptiveGrowth({...inputs,retention:1},weeks,pattern)(mixed[0].values,true);
assert.deepEqual(retained.discounted,retained.adaptive);
for(const row of retained.history)assert.deepEqual(row.recentWeights,row.weights);
const sparse=pattern.filter(({week})=>week!==26);
const observed=mixed[0].values.filter((_,j)=>pattern[j].week!==26);
for(const retention of [0,.5,1]){
 const run=adaptiveGrowth({...inputs,retention},weeks,sparse)(observed,true);
 const scores=[0,0,0];
 let previous=[0,0,0];
 for(const [j,row] of run.history.entries()){
   const current=row.weights.map(x=>Math.log(x));
   for(let k=0;k<3;k++)scores[k]=scores[k]*(j&&row.week!==run.history[j-1].week?retention:1)+current[k]-previous[k];
   const raw=scores.map(x=>Math.exp(x));
   row.recentWeights.forEach((v,k)=>close(v,raw[k]/raw.reduce((sum,n)=>sum+n)));
   previous=current;
 }
}
for(const [scenario,report] of [["matched",check],["mismatched",mismatch],["switch",switching],
 ["latest",evaluate({...switching.settings,inputs:{...switching.settings.inputs,retention:0}})]]){
 const e=report.summary.sizes[0].persistenceErrors;
 console.log("RETENTION",scenario,e.adaptive,e.discounted,JSON.stringify(e.intervals.discounted));
}
const reverseSwitch=evaluate({...config,inputs:{...config.inputs,actualPersistence:-.8,transition:{after:26,persistence:.8}}});
for(const [name,test] of [["forward",switching],["reverse",reverseSwitch]]){
 const stats=test.summary.sizes[0].persistenceErrors;
 const changes=test.batches.map(b=>{
   const e=b.persistenceErrors.sizes[0];
   return e.discounted-e.adaptive;
 });
 console.log(name,JSON.stringify(stats),JSON.stringify(changes));
}
const {changeForecast}=require("../src/individual_growth");
const changing=changeForecast(inputs,weeks,pattern)(mixed[0].values,true);
assert.equal(changing.models.length,21);
assert.deepEqual(changing.timing.map(x=>x.after),[null,26,30,34]);
close(changing.models.reduce((s,r)=>s+r.weight,0),1);
assert.deepEqual(changing,changeForecast({...inputs,transition:{after:26,persistence:-1},actualPersistence:1,actualNoise:1},weeks,pattern)(mixed[0].values,true));
const prior=changeForecast(inputs,weeks,[])([],true);
close(prior.changeWeight,.5);
for(const m of prior.models)close(m.weight,m.prior);
const fixedOnly=changeForecast({...inputs,changePrior:0},weeks,pattern)(mixed[0].values,true);
for(const key of ["sizes","rates"])for(let m=0;m<3;m++){
 close(fixedOnly[key][m],single.adaptive[key][m]);
 for(const bound of ["low","high"])close(fixedOnly.intervals[key][m][bound],single.adaptive.intervals[key][m][bound],1e-7);
}
for(const changePrior of [-.1,1.1,null,NaN,".5"])assert.throws(()=>changeForecast({...inputs,changePrior},weeks,pattern),RangeError);
assert.throws(()=>changeForecast(inputs,weeks,[{week:38,metric:0}]),RangeError);
assert.deepEqual(combined.changeStudy,mismatch.changeStudy);
for(const [name,test] of [["matched",check],["mismatch",mismatch],["forward",switching],["reverse",reverseSwitch]]){
 console.log("CHANGE",name,JSON.stringify(test.changeStudy.sizes[0]),JSON.stringify(test.summary.sizes[0].persistenceErrors.intervals.adaptive));
}
