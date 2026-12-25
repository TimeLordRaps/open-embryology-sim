const assert=require("node:assert/strict");
const {matchedRevisions}=require("../src/revisions");
const {cases}=require("../src/trajectory");
const {measurements,scanReading}=require("../src/growth");
const {visitRecord,firstPlan}=require("../src/continuity");
function run(index,hour,hold=0,reader=scanReading){
 const plans=Array.from({length:4},(_,i)=>({...firstPlan,hold:i===2?hold:0}));
 const r=visitRecord(cases[1],index,measurements[0],hour,plans,reader);
 return matchedRevisions(r.review,r.absoluteHour);
}
assert.deepEqual(run(2,10),[]);
const rows=run(2,11);
assert.deepEqual(rows.map(r=>[r.from,r.to,r.week,r.step,r.future]),[[18,24,30,6,true],[18,24,36,6,true]]);
assert.equal(rows[0].widthChange.toFixed(2),"-5.95");
assert.equal(rows[0].shift.toFixed(2),"-2.94");
assert.deepEqual(run(2,48,4),[]);
assert.deepEqual(run(3,0,6).map(r=>r.week),[36]);
assert.deepEqual(run(3,0).map(r=>r.future),[false,true]);
assert.deepEqual(run(3,0,0,(name,w,m)=>w===24?null:scanReading(name,w,m)),[]);
const altered=run(2,11,0,(name,w,m)=>w===24?227:scanReading(name,w,m));
assert.deepEqual(altered[0].prior,rows[0].prior);
assert.ok(Math.abs(altered[0].shift-rows[0].shift-10)<1e-10);
assert.ok(Math.abs(altered[0].widthChange-rows[0].widthChange)<1e-10);
const issue=(released,step)=>({released,grids:[{step,points:[{week:30}]}]});
for(const second of [issue(2,5),issue(1,6),issue(30*168,6),issue(5400,6)]){
 assert.deepEqual(matchedRevisions({issued:[issue(1,6),second]},5100),[]);
}
console.log("Matched targets, spacing, timing, delays, missingness and sensitivity passed");
