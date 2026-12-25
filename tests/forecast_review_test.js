const assert=require("node:assert/strict");
const {cases}=require("../src/trajectory");
const {scanReading,measurements}=require("../src/growth");
const {visitRecord,firstPlan,restoreVisit}=require("../src/continuity");
const {forecastReview}=require("../src/forecast_review");
const plans=Array.from({length:4},()=>({...firstPlan}));
const run=(index,hour,reader=scanReading)=>visitRecord(cases[1],index,measurements[0],hour,plans,reader);
const saved=run(1,11);
const pending=run(2,10);
const released=run(2,11);
const altered=run(2,11,(name,w,m)=>w===24?300:scanReading(name,w,m));
const original=saved.review.issued[0];
assert.deepEqual(original.grids.find(g=>g.step===original.primary).points,saved.snapshot.forecast);
for(const record of [pending,released,altered])assert.deepEqual(record.review.issued[0],original);
assert.equal(pending.review.checks[2].status,"Pending");
assert(!Object.hasOwn(pending.review.checks[2],"observed"));
assert.equal(pending.review.checks[2].mean,released.review.checks[2].mean);
assert.equal(released.review.checks[2].mean,altered.review.checks[2].mean);
assert.equal(altered.review.checks[2].error-released.review.checks[2].error,83);
assert.equal(altered.review.checks[2].inside,false);
assert.equal(released.review.checks[2].grid,"Alternate");
const tampered=structuredClone(released);
tampered.review.issued[0].grids[0].points[0].center+=1;
assert.throws(()=>restoreVisit(JSON.stringify(tampered),cases,measurements,scanReading));
plans[1].hold=6;
assert.equal(run(2,48).review.checks[2].status,"No prior projection");
plans[1].mode="queued";
assert.deepEqual(run(2,48).review.issued.map(a=>a.week),[24]);
plans[1]={...firstPlan};
plans[2].hold=8;
assert.equal(run(3,10).review.checks[2].status,"Pending");
assert.deepEqual(run(3,11).review.checks[2],released.review.checks[2]);
plans[2]={...firstPlan};
for(const c of cases)for(const m of measurements){
 const r=visitRecord(c,3,m,48,plans,scanReading);
 const rows=r.review.checks.filter(x=>x.status==="Scored");
 for(const row of rows){
  assert(row.issued<row.week*168);
  assert.equal(row.observed,scanReading(c.name,row.week,m));
  assert.equal(row.absoluteError,Math.abs(row.observed-row.mean));
 }
 console.log(c.name,m,rows.map(row=>[row.week,row.grid,row.error.toFixed(2)]));
}
function row(week,observed){return {week,observed,status:"Available",release:week*168+1};}
const custom=forecastReview([row(16,123),row(28,240),row(31,270)],measurements[0],19,32*168);
assert.equal(custom.checks[1].grid,"Main");
assert.equal(custom.checks[1].step,4);
assert.equal(custom.checks[2].status,"No matching week");
console.log("Projection invariance, changed outcome, exact matching, delays, tampering and missingness passed");

const {trendReview}=require("../src/forecast_review");
const compare=r=>trendReview(r.review,r.timeline).at(-1);
const final=run(3,11);
const t=compare(final);
assert.equal(t.leadHours,1333);
assert.equal(t.trend,217+8*(217-149)/6);
assert.equal(t.gain.toFixed(2),"11.38");
assert.deepEqual(compare({...final,timeline:[...final.timeline].reverse()}),t);
assert.equal(compare(released).status,"Needs two released scans");
const waiting=compare(run(3,10));
assert.equal(waiting.trend,t.trend);
assert.equal(waiting.status,"Pending");
assert(!Object.hasOwn(waiting,"gain"));
const closer=compare(run(3,11,(name,w,m)=>w===32?308:scanReading(name,w,m)));
assert.equal(closer.trend,t.trend);
assert(closer.gain<0);
const delayed=final.timeline.map(r=>r.week===18?{...r,release:final.timeline[2].release+1}:r);
assert.equal(compare({...final,timeline:delayed}).status,"Needs two released scans");
