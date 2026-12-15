"use strict";
const assert=require("node:assert/strict");
const {stability}=require("../src/allocation_holdout");
const fixture=()=>Array.from({length:3},()=>Array.from({length:3},()=>[4,1,3]));
const stable=stability(fixture());
assert.equal(stable.status,"STABLE");
assert.equal(stable.winner,1);
assert.equal(stable.margin,2);
for(const [change,expected] of [
 [g=>{g[0][2]=[1,1,4]},["Tie"]],
 [g=>{g[2]=g[2].map(()=>[1,3,4])},["Shift"]],
 [g=>{g[1][1]=[4,3,1]},["Path split"]],
 [g=>{g[0][0]=[4,3,1];g[1][2]=[0,2,0]},["Tie","Shift","Path split"]]
]){
 const g=fixture();
 change(g);
 const result=stability(g);
 assert.equal(result.status,"UNKNOWN");
 assert.equal(result.winner,null);
 assert.deepEqual(result.reasons,expected);
}
for(const x of [null,undefined,Infinity,NaN,-1,"1"]){
 const g=fixture();
 g[2][1][2]=x;
 assert.throws(()=>stability(g),RangeError);
}
assert.throws(()=>stability(Array(3)),RangeError);
const gap=fixture();
gap[2][0]=[1.00001,1,3];
assert.equal(stability(gap).winner,1);
assert.ok(stability(gap).margin<.000011);
console.log("Stable, tie, split, shift, combined, invalid and near-tie checks passed");

// Replay one complete panel from the exported forecasts. Rebuild each
// outcome using increments, independently of compareSize's offset state.
const {report}=require("../src/cohort_calibration").setup();
const {profileReport}=require("../src/allocation_staffing");
const {baselineSamples}=require("../src/allocation_ensemble");
const {evaluateHoldout}=require("../src/allocation_holdout");
const reference=JSON.parse(require("node:fs").readFileSync(require.resolve("../src/reference_data.js"),"utf8").trim().split(" = ")[1].slice(0,-1));
function first(group){
 const r=profileReport(report,group);
 r.people.length=r.schedules[0].results.length=1;
 return r;
}
const earlier=first("earlier"),later=first("later");
const experiments=evaluateHoldout({earlier,later},reference);
const trial=experiments.trials[0];
const record=trial.records[0],study=earlier.schedules[0].results[0].study;
const {truth}=baselineSamples({...study.inputs,seed:record.seed},study.weeks,record.readings,1024);
for(const [j,model] of record.models.entries()){
 for(const [k,[start,end]] of [[0,1024],[0,512],[512,1024]].entries()){
   for(const f of [0,1,2]){
     const losses=model.gains.map(gain=>{
       let sum=0;
       for(let d=start;d<end;d++)for(let m=0;m<3;m++){
         let raw=record.readings[1][m],size=raw;
         for(const [i,v] of model.visits.entries()){
           const a=v.metrics[m];
           size+=truth[i][m][d]-raw+gain*(size-a.previousMedian)*(a.median/a.previousMedian-1);
           raw=truth[i][m][d];
           sum+=Math.abs(size-a.forecasts[f]);
         }
       }
       return sum/((end-start)*3*model.visits.length);
     });
     assert.ok(Math.abs(Math.max(...losses)-record.stability.checks[j][k].values[f])<1e-9);
   }
 }
}
console.log("All 27 scores matched direct outcome replay for one case");
const {adjustScan}=require("../src/allocation_holdout");
assert.deepEqual(adjustScan([10,20,30],[13,23,33]),{correction:1.5,adjusted:[11.5,21.5,31.5]});
assert.deepEqual(adjustScan([10,20,30],[7,20,33]).adjusted,[7,20,33]);
assert.throws(()=>adjustScan([1,2,null],[1,2,3]),RangeError);
const {compareSize,robustness}=require("../src/allocation_size");
const offsetCase=experiments.offsetStudy.trials[0].records[0];
const sampleOffset=second=>baselineSamples({...study.inputs,seed:offsetCase.seed},study.weeks,[offsetCase.readings[0],second],1024);
const originalPaths=sampleOffset(offsetCase.readings[1]).truth;
for(const scan of offsetCase.scans){
 for(const key of ["original","candidate"]){
   const second=key==="original"?scan.observed:scan.adjusted;
   const {visits}=sampleOffset(second);
   const result=compareSize({visits,truth:originalPaths},study.weeks[1],second,reference,offsetCase.readings[1]);
   assert.deepEqual(robustness([result]).individual[0].map(x=>x.worst.value),scan[key][0]);
 }
}
console.log("All six fits matched ensemble replay against unchanged outcomes");
const {adaptiveScan}=require("../src/allocation_holdout");
for(const [residual,expected] of [
 [[2,4,100],1], [[-100,-2,-4],-1], [[-3,3,3],0], [[3,3,0],0], [[3,3,3],1.5]
]){
 const predicted=[10,20,30];
 const observed=predicted.map((x,i)=>x+residual[i]);
 const result=adaptiveScan(predicted,observed);
 assert.equal(result.correction,expected);
 assert.deepEqual(result.adjusted,observed.map(x=>x-expected));
 assert.equal(adaptiveScan(predicted.toReversed(),observed.toReversed()).correction,expected);
}
assert.throws(()=>adaptiveScan([1,2,3],[1,2,NaN]),RangeError);
console.log("Adaptive scan signs, outliers, ties, order and invalid readings passed");
const {evaluateRange}=require("../src/allocation_ranges");
const intervals=[{low:0,high:2},{low:-1,high:1},{low:1,high:3}];
const resultRange=evaluateRange(intervals,[-2,0,2,4]);
assert.equal(resultRange.original.hits,2);
assert.equal(resultRange.original.score,12);
assert.equal(resultRange.combined.score,9);
assert.throws(()=>evaluateRange(intervals,[]),RangeError);
assert.throws(()=>evaluateRange(intervals,[NaN]),RangeError);
assert.throws(()=>evaluateRange([...intervals.slice(1),{low:3,high:1}],[1]),RangeError);
const rangeCase=experiments.rangeStudy.trials[0].records[0];
const replay=baselineSamples({...study.inputs,seed:rangeCase.seed},study.weeks,rangeCase.readings,1024);
for(const scan of rangeCase.scans){
 const observed=rangeCase.readings[1].map(x=>x+scan.offset);
 const methods=[observed,adjustScan(rangeCase.predicted,observed).adjusted,adaptiveScan(rangeCase.predicted,observed).adjusted];
 for(const [i,reading] of methods.entries()){
   const fit=baselineSamples({...study.inputs,seed:rangeCase.seed},study.weeks,[rangeCase.readings[0],reading],1024);
   fit.visits.forEach((visit,t)=>visit.metrics.forEach(({low,high},j)=>{
     assert.deepEqual(scan.rows[t*3+j].bounds[i],{low,high});
   }));
 }
 scan.rows.forEach((row,index)=>{
   const outcomes=replay.truth[Math.floor(index/3)][index%3];
   for(const {low,high,hits,score} of [row.original,row.combined]){
     const misses=outcomes.filter(y=>y<low||y>high);
     assert.equal(hits,1024-misses.length);
     const penalty=misses.reduce((sum,y)=>sum+(y<low?low-y:y-high)*10,0);
     assert.ok(Math.abs(score-(high-low+penalty/1024))<1e-9);
   }
 });
}
console.log("All nine range fits, coverage and penalties matched direct replay");
const {trajectory}=require("../src/allocation_ranges");
const unitRows=Array.from({length:6},()=>({original:{low:-1,high:1},combined:{low:-1,high:1,width:2}}));
const zeros=()=>Array.from({length:2},()=>Array.from({length:3},()=>[0,0,0,0]));
const training=zeros(),checking=zeros();
training[1][2][3]=2;
checking[0][0][0]=2;
checking[1][2][1]=-3;
const paired=trajectory(unitRows,training,checking);
assert.equal(paired.multiplier,2);
assert.equal(paired.combined,2);
assert.equal(paired.expanded,3);
checking[1][2][1]=1;
assert.equal(trajectory(unitRows,training,checking).multiplier,2);
checking[1][0].pop();
assert.equal(trajectory(unitRows,training,checking).status,"UNKNOWN");
assert.equal(trajectory(unitRows,training.slice(1),zeros()).status,"UNKNOWN");
assert.equal(trajectory(unitRows,zeros().map(v=>v.map(a=>a.slice(1))),zeros()).status,"UNKNOWN");
for(const scan of rangeCase.scans){
 const shifted=rangeCase.readings[1].map(x=>x+scan.offset);
 const fit=baselineSamples({...study.inputs,seed:rangeCase.seed},study.weeks,[rangeCase.readings[0],shifted],1024);
 function direct(paths,method){
   return Array.from({length:1024},(_,d)=>Math.max(...scan.rows.map((r,j)=>{
     const {low,high}=r[method];
     const x=paths[Math.floor(j/3)][j%3][d];
     return Math.abs(2*x-low-high)/(high-low);
   })));
 }
 const factor=Math.max(1,direct(fit.columns,"combined").sort((a,b)=>a-b)[819]);
 assert.ok(Math.abs(factor-scan.trajectory.multiplier)<1e-10);
 for(const method of ["original","combined","expanded"]){
   const ratios=direct(replay.truth,method==="original"?"original":"combined");
   assert.equal(scan.trajectory[method],ratios.filter(x=>x<=(method==="expanded"?factor:1)).length);
 }
}
console.log("Whole-path counts, split isolation, missing paths and rank replay passed");
const shiftCase=experiments.shiftStudy.trials[0].records[0];
const shiftedPaths=second=>baselineSamples({...study.inputs,seed:shiftCase.seed},study.weeks,[shiftCase.readings[0],second],1024);
const testPaths=shiftedPaths(shiftCase.readings[1]).truth;
for(const scan of shiftCase.scans){
 const visible=shiftCase.readings[1].map(x=>x+scan.offset);
 function normalized(paths){
   return Array.from({length:1024},(_,d)=>Math.max(...scan.rows.map((row,j)=>{
     const {low,high}=row.combined;
     return Math.abs(2*paths[Math.floor(j/3)][j%3][d]-low-high)/(high-low);
   })));
 }
 const scales=[0,-3,3].map(delta=>Math.max(1,normalized(shiftedPaths(visible.map(x=>x+delta)).columns).sort((a,b)=>a-b)[819]));
 const robust=scan.trajectory.robust;
 scales.forEach((x,j)=>assert.ok(Math.abs(x-robust.scales[j])<1e-10));
 assert.equal(normalized(testPaths).filter(x=>x<=Math.max(...scales)).length,robust.hits);
}
assert.equal(trajectory(unitRows,training,zeros(),[zeros()]).status,"UNKNOWN");
const outlier=zeros();
outlier[0][0][0]=4;
assert.equal(trajectory(unitRows,training,zeros(),[zeros(),outlier]).robust.multiplier,4);
assert.equal(trajectory(unitRows,training,outlier,[outlier,zeros()]).robust.multiplier,4);
console.log("Five shifts, 15 calibration scenarios and missing alternatives passed");
const oneSided=trajectory(unitRows,training,zeros(),[zeros(),outlier]).asymmetric;
assert.equal(oneSided.upper,4);
assert.ok(oneSided.lower<4);
const reversed=outlier.map(visit=>visit.map(col=>col.map(x=>-x)));
const twoSided=trajectory(unitRows,training,zeros(),[reversed,outlier]).asymmetric;
assert.deepEqual([twoSided.lower,twoSided.upper],[4,4]);
for(const series of [experiments.shiftStudy,experiments.asymmetricStudy]){
 const person=series.trials[0].records[0];
 const paths=second=>baselineSamples({...study.inputs,seed:person.seed},study.weeks,[person.readings[0],second],1024);
 const check=paths(person.readings[1]).truth;
 for(const scan of person.scans){
   const {lower,upper,hits}=scan.trajectory.asymmetric;
   function covered(columns){
     let count=0;
     for(let d=0;d<1024;d++){
       if(scan.rows.every(({combined:{low,high}},j)=>{
         const x=columns[Math.floor(j/3)][j%3][d];
         const center=(low+high)/2,half=(high-low)/2;
         return x>=center-lower*half-1e-10&&x<=center+upper*half+1e-10;
       }))count++;
     }
     return count;
   }
   assert.equal(covered(check),hits);
   const fits=[0,-3,3].map(delta=>paths(person.readings[1].map(x=>x+scan.offset+delta)).columns);
   for(const fit of fits)assert.ok(covered(fit)>=820);
   const replacement=trajectory(scan.rows,fits[0],fits[1],fits.slice(1)).asymmetric;
   assert.deepEqual([replacement.lower,replacement.upper],[lower,upper]);
 }
}
console.log("Split bounds, 30 calibration counts, ten checks and evaluation isolation passed");
assert.equal(trajectory(unitRows,training,zeros(),[zeros(),outlier]).buffered.status,"UNKNOWN");
const bufferedPerson=experiments.bufferStudy.trials[0].records[0];
const generate=second=>baselineSamples({...study.inputs,seed:bufferedPerson.seed},study.weeks,[bufferedPerson.readings[0],second],1024);
const validation=generate(bufferedPerson.readings[1]).truth;
for(const scan of bufferedPerson.scans){
 const visible=bufferedPerson.readings[1].map(x=>x+scan.offset);
 const fits=[0,-3,3].map(delta=>generate(visible.map(x=>x+delta)).columns);
 const selected=scan.trajectory.buffered;
 const direct=paths=>Array.from({length:1024},(_,d)=>{
   const deviations=scan.rows.map(({combined:{low,high}},j)=>
     (2*paths[Math.floor(j/3)][j%3][d]-high-low)/(high-low));
   return [-Math.min(...deviations),Math.max(...deviations)];
 });
 const counts=(pairs,l,r)=>pairs.filter(([a,b])=>a<=l+1e-10&&b<=r+1e-10).length;
 const trainingPairs=fits.map(direct);
 assert.deepEqual(trainingPairs.map(p=>counts(p,selected.lower,selected.upper)),selected.calibration);
 assert.ok(Math.min(...selected.calibration)>=872);
 assert.equal(counts(direct(validation),selected.lower,selected.upper),selected.hits);
 const replacement=trajectory(scan.rows,fits[0],fits[1],fits.slice(1)).buffered;
 assert.deepEqual([replacement.lower,replacement.upper],[selected.lower,selected.upper]);
 for(let i=-6;i<=6;i++){
   const l=1+i/20,r=1-i/20;
   const size=Math.max(...trainingPairs.map(p=>p.map(([a,b])=>Math.max(a/l,b/r)).sort((x,y)=>x-y)[871]));
   assert.ok(selected.lower+selected.upper<=Math.max(1,size*l)+Math.max(1,size*r)+1e-9);
 }
}
console.log("Buffered counts, evaluation isolation and 65 width comparisons passed");
