"use strict";
const assert=require("node:assert/strict");
const {scannerStudy,earlierReports}=require("../src/scanner_cohort");
const {jointCohortData}=require("../src/joint_cohort");
const study={anchor:{week:18,sizes:[149,125,26]},step:4,persistence:.5,spread:3,
 headAbdomen:.8,headFemur:.6,residual:.5,noise:3,seed:73,batch:1,noiseStream:1,
 scannerModel:{sharedError:.8,scanners:[1,2],commonShare:.5},
 reportWeeks:[[22,26,null],[27,27,30]]};
const base={study,review:26,metric:0,after:22,persistence:-.8,correlation:0,advance:"all"};
const report=earlierReports(base);
assert.deepEqual(report,earlierReports(JSON.parse(JSON.stringify(report.inputs))));
assert.deepEqual(report.dates,[[22,26,null],[26,26,26]]);
const partial=earlierReports({...base,advance:3});
assert.deepEqual(partial.dates,[[22,26,null],[26,27,30]]);
for(const invalid of [{review:25},{review:30},{metric:3},{advance:2},{advance:1},{advance:6},{after:23},{correlation:2},{persistence:.1}])
 assert.throws(()=>earlierReports({...base,...invalid}),RangeError);
const original=scannerStudy(study);
const stats=original.example.revisions[0].metrics[0].growth[0].combined[0];
const {model,reading,update}=jointCohortData({...study,scannerModel:undefined,...original.seeds,
 now:18,actualNoise:3,actualPersistence:.5,transition:{after:22,persistence:-.8}});
const hits={within:0,beyond:0};
let recovered=0,lost=0,checks=0;
for(const [i,path] of model.paths.entries()){
 const observed=path.slice(0,2).map(row=>row.map(reading));
 const outcome=path[2][0],row=report.paths[i];
 assert.equal(row.outcome,outcome);
 assert.equal(row.number,i+1);
 assert.deepEqual(row.readings,[observed[0].slice(0,2).concat(null),observed[1]]);
 for(const [dates,forecast] of [[study.reportWeeks,row.original],[report.dates,row.earlier],[partial.dates,partial.paths[i].earlier]]){
   const scans=[study.anchor,...observed.map((sizes,k)=>({week:22+k*4,
     sizes:sizes.map((v,m)=>dates[k][m]!==null&&dates[k][m]<=26?v:null)}))];
   const result=update({...study,now:26,scans,partial:true,arrivals:[[18,18,18],...dates]}).scannerForecast.future[0].updated[0];
   for(const key of ["mean","low","high"])assert.ok(Math.abs(result[key]-forecast[key])<1e-8);
   assert.equal(forecast.inside,result.low<=outcome&&outcome<=result.high);
   checks++;
 }
 hits[row.original.group]++;
 recovered+=Number(!row.original.inside&&row.earlier.inside);
 lost+=Number(row.original.inside&&!row.earlier.inside);
 assert.deepEqual(row.original,partial.paths[i].original);
 assert.equal(partial.paths[i].readings[1][1],null);
}
assert.equal(hits.within,stats.groups.within.count);
assert.equal(hits.beyond,stats.groups.beyond.count);
assert.equal(report.summary.original,stats.covered);
assert.equal(report.summary.recovered,recovered);
assert.equal(report.summary.lost,lost);
assert.ok(lost&&recovered);
const unchanged=earlierReports({...base,review:29,study:{...study,reportWeeks:[[22,26,null],[27,27,null]]}});
assert.ok(unchanged.paths.every(r=>JSON.stringify(r.original)===JSON.stringify(r.earlier)));
let comparisons=0;
for(const r of original.example.revisions){
 for(const branch of r.metrics[1].growth)for(const pair of branch.combined){
   const replay=earlierReports({...base,review:r.week,metric:1,after:branch.after,
     persistence:branch.persistence,correlation:pair.correlation});
   assert.equal(replay.summary.original,pair.covered);
   assert.equal(replay.summary.earlier,pair.covered+replay.summary.recovered-replay.summary.lost);
   assert.equal(replay.summary.closer+replay.summary.farther+replay.summary.tied,original.count);
   for(const group of ["within","beyond"]){
     const rows=replay.paths.filter(p=>p.original.group===group);
     assert.equal(rows.length,pair.groups[group].count);
     assert.equal(rows.filter(p=>p.original.inside).length,pair.groups[group].covered);
   }
   assert.ok(Math.abs(replay.paths[0].original.mean-pair.exampleMean)<1e-8);
   comparisons++;
 }
}
console.log(comparisons,"combined settings and review snapshots matched original groups");
console.log(checks,"direct paired forecasts matched, recovered",recovered,"lost",lost);
