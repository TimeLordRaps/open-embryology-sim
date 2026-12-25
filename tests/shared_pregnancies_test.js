"use strict";
const assert=require("node:assert/strict");
const {sharedPregnancies}=require("../src/shared_pregnancies");
const {scannerStudy}=require("../src/scanner_cohort");
const base={step:4,persistence:.5,spread:3,headAbdomen:.8,headFemur:.6,residual:.5,noise:3,batch:1,
 scannerModel:{sharedError:.8,scanners:[1,1],commonShare:.5},offset:0,
 hospital:{capacity:6,backlog:6,other:3,closed:0}};
const sample=sharedPregnancies(base);
assert.deepEqual(sharedPregnancies(JSON.parse(JSON.stringify(sample.inputs))),sample);
assert.deepEqual(sample.schedules.map(s=>s.results.map(r=>r.timely)),[[6,3],[3,6],[5,4],[4,5]]);
assert.deepEqual(sample.people.map(p=>[p.name,p.anchor.week,p.seed]),[["Aster",20,19],["Clover",18,73]]);
let runs=0;
function verify(config){
 const {step,offset,hospital:h}=config;
 const n=2*(config.pairs??1);
 const starts=Array.from({length:n},(_,i)=>Math.max(0,i%2?offset:-offset)+Math.floor(i/2)*(config.interval??0));
 const first=starts.map((_,i)=>(i%2?18:20)+step);
 const end=Math.max(...first.map((v,i)=>40-v+starts[i]));
 const {schedules}=sharedPregnancies(config);
 for(const s of schedules){
   const line=Array(h.backlog).fill(null);
   const partner=h.partner;
   let remote=partner?.backlog??0;
   const dates=Array.from({length:n},()=>[Array(3).fill(null),Array(3).fill(null)]);
   assert.equal(s.tickets.length,6*n);
   assert.equal(s.ledger.length,end+1);
   const order=Array.from({length:n},(_,i)=>s.reverse?n-1-i:i);
   assert.equal(s.results.length,n);
   for(const field of ["seed","noiseSeed"]){
     const seeds=s.results.map(r=>r.study.seeds[field]);
     assert.equal(new Set(seeds).size,n);
     assert.deepEqual(seeds,schedules[0].results.map(r=>r.study.seeds[field]));
   }
   const keys=s.interleave?[0,1,2].flatMap(m=>order.map(i=>[i,m])):order.flatMap(i=>[0,1,2].map(m=>[i,m]));
   for(let w=0;w<=end;w++){
     const row=s.ledger[w];
     assert.equal(row.opening,line.length);
     line.push(...Array(h.other).fill(null));
     for(const [i,m] of keys){
       const v=(w-starts[i])/step;
       if(v===0||v===1)line.push({i,m,v});
     }
     const slots=w<h.closed?0:h.capacity;
     const processed=line.splice(0,slots);
     if(partner){
       remote+=partner.other;
       const used=Math.min(remote,partner.capacity);
       remote-=used;
       processed.push(...line.splice(0,Math.min(partner.limit,partner.capacity-used)));
     }
     assert.equal(row.remote,remote);
     assert.equal(row.waiting,line.length);
     assert.equal(row.completed,processed.length);
     assert.ok(row.completed<=slots+row.help);
     for(const job of processed.filter(Boolean)){
       const {i,m,v}=job;
       const date=first[i]+w-starts[i];
       if(date<=40)dates[i][v][m]=date;
       assert.equal(s.tickets.find(t=>t.i===i&&t.m===m&&t.visit===v).released,w);
     }
   }
   for(const [i,r] of s.results.entries()){
     assert.deepEqual(r.study.inputs.reportWeeks,dates[i]);
     const review=first[i]+step;
     const timely=dates[i][0].filter(w=>w!==null&&w<review).length+dates[i][1].filter(w=>w===review).length;
     assert.equal(r.timely,timely);
     if(offset===0&&h.capacity===6)assert.deepEqual(scannerStudy(r.study.inputs),r.study);
   }
   assert.equal(s.total,s.results.reduce((n,r)=>n+r.timely,0));
   const counts=s.results.map(r=>r.timely);
   assert.deepEqual(s.distribution,Array.from({length:7},(_,k)=>counts.filter(c=>c===k).length));
   assert.equal(s.gap,Math.max(...counts)-Math.min(...counts));
   if(n===2&&offset!==0&&Math.abs(offset)!==step)assert.deepEqual(s.results,schedules[0].results);
   runs++;
 }
}
for(const step of [4,5,6])for(let offset=-step;offset<=step;offset++)verify({...base,step,offset});
for(const hospital of [{...base.hospital,capacity:0},{...base.hospital,capacity:1,backlog:12},
 {...base.hospital,capacity:50},{...base.hospital,capacity:0,closed:4,partner:{capacity:7,other:2,backlog:8,limit:4,shared:true}}])
 for(const offset of [-4,0,1,4])verify({...base,hospital,offset});
for(const [pairs,interval,offset,capacity] of [[4,0,0,6],[4,1,0,12],[2,2,-2,0],[8,2,4,10],[8,0,0,50],[6,1,-1,5]])
 verify({...base,pairs,interval,offset,hospital:{...base.hospital,capacity}});
const population=sharedPregnancies({...base,pairs:4});
assert.deepEqual(population.schedules.map(s=>[s.total,s.gap,s.distribution[0]]),[[15,3,3],[15,3,3],[15,1,0],[15,1,0]]);
for(const noiseStream of [-1,16,null,1.5])assert.throws(()=>scannerStudy({...sample.schedules[0].results[0].study.inputs,noiseStream}),RangeError);
for(const patch of [{pairs:0},{pairs:9},{pairs:1.5},{interval:3},{interval:-1},{offset:5},{offset:-5},{offset:1.5},{step:7},{hospital:{...base.hospital,capacity:-1}},
 {hospital:{...base.hospital,surge:{extra:4,duration:2}}}])assert.throws(()=>sharedPregnancies({...base,...patch}),RangeError);
console.log(runs,"shared schedules matched independent queue, release dates and cutoffs");

const {jointUpdate}=require("../src/joint_update");
const {measurements}=require("../src/growth");
// Varied anchors come from the INTERGROWTH-21st equations, recomputed here directly.
const {sizeCentile}=require("../src/intergrowth_size");
let historyChecks=0;
for(const [step,interval,offset,capacity] of [[4,0,0,6],[5,1,2,0],[6,2,-2,50]]){
 const config={...base,step,interval,offset,pairs:8,profiles:"varied",hospital:{...base.hospital,capacity}};
 const report=sharedPregnancies(config);
 assert.equal(new Set(report.people.map(p=>JSON.stringify(p.anchor))).size,16);
 assert.deepEqual(report.sources.map(s=>s.metric),measurements);
 for(const s of report.sources){
   assert.equal(s.source,"https://doi.org/10.1016/S0140-6736(14)61490-2");
   assert.match(s.citation,/Papageorghiou et al\., Lancet 2014, Table 2/);
   assert.ok(!("sha256" in s),"no bundled table digest");
 }
 for(const [i,p] of report.people.entries()){
   assert.equal(p.percentile,[10,50,90][i%3]);
   assert.equal(p.anchor.week,16+i%7);
   assert.deepEqual(p.anchor.sizes,measurements.map(name=>sizeCentile(name,p.anchor.week,[10,50,90][i%3])));
   for(const s of report.schedules){
     const {inputs,weeks,example}=s.results[i].study;
     assert.deepEqual(inputs.anchor,p.anchor);
     assert.equal(example.pathIndex,0);
     assert.deepEqual(example.outcome,report.schedules[0].results[i].study.example.outcome);
     const scans=[p.anchor,...example.visible.map((sizes,j)=>({week:weeks[j],sizes}))];
     for(const [j,row] of inputs.reportWeeks.entries())for(const [m,w] of row.entries())
       assert.equal(example.visible[j][m]===null,w===null||w>weeks[1]);
     const replay=jointUpdate({...inputs,scans,partial:true,now:weeks[1],arrivals:[Array(3).fill(p.anchor.week),...inputs.reportWeeks]});
     const next=replay.scannerForecast.future[0];
     assert.equal(next.week,weeks[2]);
     for(const [m,r] of next.updated.entries())for(const key of ["mean","low","high"])
       assert.ok(Math.abs(example.forecast[m][key]-r[key])<1e-8);
     historyChecks++;
   }
 }
}
assert.throws(()=>sharedPregnancies({...base,profiles:"invalid"}),RangeError);
console.log(historyChecks,"varied histories matched direct forecasts from visible readings and local reference rows");

// Delayed first and second readings, simultaneous releases, a missing reading
// and a target-week release. Rebuild every path without interpolation.
const {jointCohortData}=require("../src/joint_cohort");
const prior=sample.schedules[0].results[0].study.inputs;
const schedule=[[24,29,30],[29,31,32]];
const revised=scannerStudy({...prior,reportWeeks:schedule});
const revisions=revised.example.revisions;
assert.deepEqual(revisions.map(r=>r.week),[28,29,30,31]);
assert.deepEqual(revisions[0].forecast,revised.example.forecast);
assert.deepEqual(revisions[0].visible,revised.example.visible);
assert.deepEqual(scannerStudy({...prior,reportWeeks:[[24,29,30],[29,31,null]]}).example,revised.example);
assert.deepEqual(scannerStudy({...prior,reportWeeks:[[24,29,null],[29,null,null]]}).example.revisions,revisions.slice(0,2));
const {anchor,noise,persistence,step,spread,headAbdomen,headFemur,residual}=prior;
const generator=jointCohortData({anchor,noise,persistence,step,spread,headAbdomen,headFemur,residual,
 ...revised.seeds,actualNoise:noise,actualPersistence:persistence,now:anchor.week});
const totals=revisions.map(()=>[0,1,2].map(()=>({sum:0,covered:0,closer:0,farther:0,tied:0})));
let revisionChecks=0;
for(const [id,path] of generator.model.paths.entries()){
 const x=path[0].map(()=>generator.reading(0)),z=path[1].map(()=>generator.reading(0));
 const values=[path[0].map((v,m)=>v+x[m]),path[1].map((v,m)=>v+.8*x[m]+.6*z[m])];
 const initial=[];
 for(const [j,r] of revisions.entries()){
   const visible=values.map((row,k)=>row.map((v,m)=>schedule[k][m]<=r.week?v:null));
   const scans=[anchor,...visible.map((sizes,k)=>({sizes,week:revised.weeks[k]}))];
   const prediction=jointUpdate({...prior,now:r.week,scans,partial:true,
     arrivals:[[20,20,20],...schedule]}).scannerForecast.future[0];
   assert.equal(prediction.week,32);
   for(const [m,v] of prediction.updated.entries()){
     const stat=totals[j][m],error=Math.abs(v.mean-path[2][m]);
     if(!j)initial.push(error);
     stat.sum+=error;
     if(path[2][m]>=v.low&&path[2][m]<=v.high)stat.covered++;
     stat[Math.abs(error-initial[m])<1e-9?"tied":error<initial[m]?"closer":"farther"]++;
     if(!id){
       for(const field of ["low","mean","high"])assert.ok(Math.abs(v[field]-r.forecast[m][field])<1e-8);
       for(const [k,row] of visible.entries()){
         if(row[m]===null)assert.equal(r.visible[k][m],null);
         else assert.ok(Math.abs(row[m]-r.visible[k][m])<1e-8);
       }
     }
   }
   if(!id){
     const rerun=rows=>jointUpdate({...prior,now:r.week,partial:true,
       scans:[anchor,...rows.map((sizes,k)=>({sizes,week:revised.weeks[k]}))],
       arrivals:[[20,20,20],...rows.map((row,k)=>row.map(x=>x===null?null:revised.weeks[k]))]
     }).scannerForecast.future[0].updated.map(v=>v.high-v.low);
     const immediate=rerun(values);
     const omissions=[];
     for(const [visit,row] of visible.entries())for(const [metric,value] of row.entries()){
       if(value===null)continue;
       const masked=structuredClone(visible);
       masked[visit][metric]=null;
       omissions.push({visit,metric,widths:rerun(masked)});
     }
     for(const [m,v] of prediction.updated.entries()){
       const stat=r.metrics[m];
       assert.ok(Math.abs(stat.width-(v.high-v.low))<1e-8);
       assert.ok(Math.abs(stat.immediateWidth-immediate[m])<1e-8);
       assert.equal(stat.omissions.length,omissions.length);
       for(const [i,item] of omissions.entries()){
         const entry=stat.omissions[i];
         assert.equal(entry.week,revised.weeks[item.visit]);
         assert.equal(entry.metric,r.metrics[item.metric].metric);
         assert.ok(Math.abs(entry.width-item.widths[m])<1e-8);
       }
     }
   }
   revisionChecks++;
 }
}
for(const [j,r] of revisions.entries())for(const [m,v] of r.metrics.entries()){
 const expected=totals[j][m];
 assert.equal(v.covered,expected.covered);
 assert.ok(Math.abs(v.absolute-expected.sum/2000)<1e-8);
 for(const field of ["closer","farther","tied"])assert.equal(v[field],expected[field]);
 if(!j)assert.equal(v.absolute,revised.worlds[0].targets[1].metrics[m].scanner.absolute);
}
console.log(revisionChecks,"direct revision replays, target cutoff, prefixes and paired scores passed");
